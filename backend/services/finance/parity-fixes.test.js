const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./flow-fixture');
const {recordTransaction,voidTransaction,editTransaction}=require('./transactions');
const {createPayment,createCreditNote}=require('./business');
const {buildReports}=require('./reports');
const {partyStatement}=require('./party-statement');
const {updateAccount}=require('./accounts');
function report(f){return buildReports(f.data.FinanceAccount,f.data.FinanceJournal);}
function invoice(f,kind='receivable') {
 const control=kind==='receivable'?'ar':'ap',counter=kind==='receivable'?'sales':'cost',ar=kind==='receivable';
 const journal=f.add('FinanceJournal',{_id:'invoice',state:'posted',sourceType:ar?'invoice':'bill',postingDate:'2026-12-01',lines:[{accountId:control,debitMinor:ar?'10000':'0',creditMinor:ar?'0':'10000'},{accountId:counter,debitMinor:ar?'0':'10000',creditMinor:ar?'10000':'0'}]});
 return f.add('FinanceOpenItem',{_id:'item',kind,partyId:'customer',partyName:'Customer',reference:'INV',controlAccountId:control,amountMinor:'10000',documentDate:'2026-12-01',postingDate:'2026-12-01',journalId:journal._id});
}
test('void requires reason, preserves splits and audit, zeros ledger; unvoid restores values and clearing state',async t=>{
 const f=fixture(t),j=await recordTransaction({postingDate:'2026-12-01',idempotencyKey:'v',lines:[{accountId:'bank',debit:'100',credit:'0'},{accountId:'capital',debit:'0',credit:'100'}]},'staff');
 j.lines[0].reconcileState='c';
 await assert.rejects(voidTransaction(j._id,{revision:0,reason:''},'staff'),/input.invalid/);
 await voidTransaction(j._id,{revision:0,reason:'Duplicate'},'staff');
 assert.equal(j.isVoided,true);assert.equal(j.voidedLines[0].debitMinor,'10000');assert.equal(j.lines[0].reconcileState,'v');
 assert.equal(report(f).rows.find(r=>r.accountId==='bank').closing,'0.00');
 await assert.rejects(editTransaction(j._id,{revision:1},'staff'),/journal.immutable/);
 await assert.rejects(voidTransaction(j._id,{revision:0,reason:'Restore'},'staff',false,true),/journal.stale/);
 await voidTransaction(j._id,{revision:1,reason:'Correct transaction'},'staff',false,true);
 assert.equal(j.isVoided,false);assert.equal(j.lines[0].debitMinor,'10000');assert.equal(j.lines[0].reconcileState,'c');assert.equal(j.revision,2);
 assert.equal(report(f).trialBalance.difference,'0.00');
 assert.equal(f.data.FinanceAudit.filter(a=>['transaction.void','transaction.unvoid'].includes(a.action)).length,2);
});
for(const kind of ['receivable','payable']) test('paid '+kind+' credit immediately refunds excess and keeps party statement consistent',async t=>{
 const f=fixture(t),item=invoice(f,kind);
 await createPayment({kind,partyId:'customer',controlAccountId:item.controlAccountId,bankAccountId:'bank',amount:'100',postingDate:'2026-12-02',reference:'PAY',description:'Settlement',idempotencyKey:'p',allocations:[{openItemId:item._id,amount:'100'}]},'staff');
 const input={openItemId:item._id,amount:'30',taxAmount:'0',postingDate:'2026-12-03',reference:'CN',description:'Return',idempotencyKey:'c'};
 await assert.rejects(createCreditNote(input,'admin'),/account.invalid/);
 const {payment,refundJournal}=await createCreditNote({...input,refundBankAccountId:'bank'},'admin');
 assert.equal(payment.amountMinor,'0');assert.equal(String(payment.refundJournalId),String(refundJournal._id));
 const r=report(f);assert.equal(r.trialBalance.difference,'0.00');assert.equal(r.rows.find(a=>a.accountId===item.controlAccountId).closing,'0.00');
 const s=partyStatement(kind,f.data.FinanceOpenItem,f.data.FinancePayment,f.data.FinanceJournal,'2026-01-01','2026-12-31');assert.equal(s.closing,'0.00');assert.equal(s.rows.filter(a=>a.type==='refund').length,1);
 await assert.rejects(createCreditNote({...input,amount:'80',idempotencyKey:'over',refundBankAccountId:'bank'},'admin'),/source.total/);
});
test('account reparent rejects cycles/family mismatch; used accounts cannot become placeholders',async t=>{
 const f=fixture(t),parent=f.add('FinanceAccount',{_id:'parent',accountType:'asset',isActive:true,isPlaceholder:true}),child=f.add('FinanceAccount',{_id:'child',accountType:'asset',isActive:true,isPlaceholder:true,parentId:'parent'});
 await assert.rejects(updateAccount(parent._id,{parentId:child._id},'admin'),/account.parent/);
 await assert.rejects(updateAccount('capital',{parentId:'parent'},'admin'),/account.parent/);
 await updateAccount('bank',{parentId:'parent'},'admin');
 f.add('FinanceJournal',{lines:[{accountId:'bank'}]});
 await assert.rejects(updateAccount('bank',{isPlaceholder:true},'admin'),/account.inUse/);
});
test('Mongoose accepts valid void snapshot, rejects forged zero or nonzero void lines',()=>{
 const m=require('../../models/Finance'),mongoose=require('mongoose'),a=new mongoose.Types.ObjectId(),b=new mongoose.Types.ObjectId();
 const originals=[{accountId:a,debitMinor:'1000',creditMinor:'0'},{accountId:b,debitMinor:'0',creditMinor:'1000'}];
 const data={postingDate:'2026-12-01',documentDate:'2026-12-01',sourceType:'manual',sourceKey:'v',createdBy:a,isVoided:true,voidReason:'Duplicate',voidedLines:originals,lines:originals.map(l=>({...l,debitMinor:'0',creditMinor:'0',reconcileState:'v'}))};
 assert.equal(new m.FinanceJournal(data).validateSync(),undefined);
 assert.ok(new m.FinanceJournal({...data,voidedLines:[]}).validateSync());
 assert.ok(new m.FinanceJournal({...data,lines:originals}).validateSync());
});

test('partial settlement credit splits between invoice and refund; backdated refund is rejected',async t=>{
 const f=fixture(t),item=invoice(f);
 await createPayment({kind:'receivable',partyId:'customer',controlAccountId:'ar',bankAccountId:'bank',amount:'50',postingDate:'2026-12-02',reference:'PAY',description:'Partial receipt',idempotencyKey:'p',allocations:[{openItemId:item._id,amount:'50'}]},'staff');
 const input={openItemId:item._id,amount:'80',taxAmount:'0',postingDate:'2026-12-03',reference:'CN',description:'Return',idempotencyKey:'c',refundBankAccountId:'bank'};
 await assert.rejects(createCreditNote({...input,postingDate:'2026-12-01'},'admin'),/allocation.date/);
 const result=await createCreditNote(input,'admin');assert.equal(result.payment.amountMinor,'5000');assert.equal(result.payment.creditAmountMinor,'8000');assert.equal(result.payment.refundAmountMinor,'3000');
 assert.equal(report(f).rows.find(r=>r.accountId==='ar').closing,'0.00');assert.equal(report(f).rows.find(r=>r.accountId==='bank').closing,'20.00');assert.equal(report(f).trialBalance.difference,'0.00');
});
test('void cannot bypass reconciliation, schedule links or locked periods',async t=>{
 const f=fixture(t),j=await recordTransaction({postingDate:'2026-12-01',idempotencyKey:'protected',lines:[{accountId:'bank',debit:'100',credit:'0'},{accountId:'capital',debit:'0',credit:'100'}]},'staff');
 j.lines[0].reconcileState='y';await assert.rejects(voidTransaction(j._id,{revision:0,reason:'Void'},'staff'),/bank.closed/);
 j.lines[0].reconcileState='n';const period=f.add('FinancePeriod',{month:'2026-12',isLocked:true});await assert.rejects(voidTransaction(j._id,{revision:0,reason:'Void'},'staff'),/period.locked/);
 period.isLocked=false;f.add('FinanceSchedule',{templateJournalId:j._id});await assert.rejects(voidTransaction(j._id,{revision:0,reason:'Void'},'staff'),/journal.linked/);
 assert.equal(j.isVoided,undefined);assert.equal(j.lines[0].debitMinor,'10000');
});

