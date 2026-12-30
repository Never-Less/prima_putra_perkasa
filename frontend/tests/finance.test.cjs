const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
function load(relative, extraContext = {}) {
  const source = fs.readFileSync(
    path.resolve(__dirname, "../src/app", relative),
    "utf8",
  );
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2017,
    },
  }).outputText;
  const context = { exports: {}, Intl, URL, ...extraContext };
  vm.runInNewContext(compiled, context);
  return context.exports;
}
test("frontend exact IDR formatting includes negative subunit balances and large amounts", () => {
  const { money, units, decimal } = load("finance/_lib/finance.ts");
  assert.equal(money("-0.01", "id"), "−0,01");
  assert.equal(
    money("12345678901234567890.99", "id"),
    "12.345.678.901.234.567.890,99",
  );
  assert.equal(decimal(units("0.10") + units("0.20")), "0.30");
});
test("return URL retains all finance filters/detail and rejects external navigation", () => {
  const { safePageReturn } = load("_lib/return-url.ts");
  const value =
    "/finance?tab=journals&q=INV&state=posted&aging=overdue&from=2026-11-01&to=2026-11-30&accountId=x&includeChildren=true&collapsedAccounts=parent-id&page=3&pageSize=50&detail=y";
  assert.equal(safePageReturn(value, "/finance"), value);
  for (const value of [
    "https://hostile.example/finance",
    "//hostile.example/finance",
    "/invoice",
    "/finance/../invoice",
    "/\\hostile.example/finance",
  ])
    assert.equal(safePageReturn(value, "/finance", "fallback"), "fallback");
});
test("finance translations have id/en parity and cover literal UI keys and accounting audit events", () => {
  const { financeMessages } = load("_i18n/finance-messages.ts");
  assert.deepEqual(
    Object.keys(financeMessages.id).sort(),
    Object.keys(financeMessages.en).sort(),
  );
  for (const language of ["id", "en"]) {
    for (const [key, value] of Object.entries(financeMessages[language]))
      assert.ok(value.trim(), key);
    for (const file of [
      "finance/page.tsx",
      "finance/_components/action-form.tsx",
      "finance/_components/ledger-table.tsx",
      "finance/_components/journal-actions.tsx",
      "finance/_components/finance-confirmation.tsx",
      "finance/_components/finance-filters.tsx",
      "finance/_components/finance-navigation.tsx",
      "finance/_components/finance-overview.tsx",
      "finance/_components/status-badge.tsx",
      "finance/_components/transaction-tools.tsx",
      "finance/_components/payment-detail.tsx",
      "finance/_components/bank-reconciliation.tsx",
      "finance/_components/schedule-editor.tsx",
      "finance/_components/party-statement.tsx",
    ]) {
      const source = fs.readFileSync(
        path.resolve(__dirname, "../src/app", file),
        "utf8",
      );
      for (const match of source.matchAll(/t\("(finance\.[^"]+)"\s*[,)]/g))
        assert.ok(
          financeMessages[language][match[1]],
          `${language}: ${match[1]}`,
        );
    }
    for (const event of ["budget.save", "schedule.create", "bank.unmatch", "account.update"])
      assert.ok(financeMessages[language][`finance.audit.${event}`]);
  }
});

function journalActionsHarness(overrides = {}) {
  const source = fs.readFileSync(path.resolve(__dirname,
    "../src/app/finance/_components/journal-actions.tsx"), "utf8");
  const state = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const modules = {
    "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "fragment" },
    react: {
      useId: () => "reason-test",
      useCallback: (callback) => callback,
      useState: (initial) => {
        const index = cursor++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => { state[index] = value; }];
      },
    },
    "next/link": { default: "link" },
    "lucide-react": { RotateCcw: "rotate-icon", Trash2: "trash-icon", Undo2: "undo-icon" },
    "../../_components/confirmation-modal": { ConfirmationModal: "confirmation" },
    "../../_i18n/provider": { useI18n: () => ({ t: (key) => key }) },
  };
  const context = { exports: {}, require: (name) => {
    assert.ok(modules[name], `Unexpected dependency ${name}`);
    return modules[name];
  }, window: { prompt: () => { throw new Error("prompt() is not supported."); } } };
  vm.runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2017 },
  }).outputText, context);
  const calls = [];
  const props = {
    journal: { _id: "draft-id", state: "draft", sourceType: "manual", reference: "DRAFT-1", postingDate: "2026-11-27", description: "Fixture" },
    canAdmin: true, busy: false,
    onSave: async (...args) => { calls.push(args); return true; },
    ...overrides,
  };
  return { calls, props, render: () => {
    cursor = 0;
    const tree = context.exports.JournalActions(props);
    return { button: tree?.props.children[0], modal: tree?.props.children[1] };
  } };
}
test("draft deletion works without native prompt: opening/cancelling never writes, explicit confirmation sends the correct journal and trimmed reason", async () => {
  const h = journalActionsHarness();
  h.render().button.props.onClick();
  assert.equal(h.render().modal.props.isOpen, true);
  assert.equal(h.calls.length, 0);
  h.render().modal.props.onCancel();
  assert.equal(h.render().modal.props.isOpen, false);
  assert.equal(h.calls.length, 0);
  h.render().button.props.onClick();
  const label = h.render().modal.props.children.find((c) => c?.type === "label");
  label.props.children[1].props.onChange({ target: { value: "  Duplicate fixture  " } });
  h.render().modal.props.onConfirm();
  await new Promise(setImmediate);
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], "/transactions/draft-id");
  assert.equal(h.calls[0][1].reason, "Duplicate fixture");
  assert.equal(h.calls[0][2], "DELETE");
  assert.equal(h.render().modal.props.isOpen, false);
});
test("draft action validates reasons, retains failed dialog with backend error, and restores through the restore endpoint", async () => {
  const h = journalActionsHarness({ error: "Period is locked", onSave: async () => false });
  h.render().button.props.onClick();
  const setReason = (text) => h.render().modal.props.children.find((c) => c?.type === "label").props.children[1].props.onChange({ target: { value: text } });
  setReason("  ");
  assert.equal(h.render().modal.props.confirmDisabled, true);
  setReason("Reason");
  h.render().modal.props.onConfirm();
  await new Promise(setImmediate);
  assert.equal(h.render().modal.props.isOpen, true);
  assert.equal(h.render().modal.props.children.find((c) => c?.props.role === "alert").props.children, "Period is locked");
  const restore = journalActionsHarness({ journal: { ...h.props.journal, deletedAt: "2026-11-27" } });
  restore.render().button.props.onClick();
  restore.render().modal.props.onConfirm();
  await new Promise(setImmediate);
  assert.equal(restore.calls[0][0], "/transactions/draft-id/restore");
  assert.equal(restore.calls[0][2], "POST");
});
test("finance period presets use calendar boundaries, including prior years and leap years", () => {
  const { periodPreset, displayDate } = load("finance/_lib/finance.ts");
  const range = (name, today) => JSON.parse(JSON.stringify(periodPreset(name, today)));
  assert.deepEqual(range("all", "2026-11-27"), { from: "", to: "" });
  assert.deepEqual(range("thisMonth", "2026-11-27"), { from: "2026-11-01", to: "2026-11-30" });
  assert.deepEqual(range("lastMonth", "2026-01-02"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(range("lastMonth", "2024-03-01"), { from: "2024-02-01", to: "2024-02-29" });
  assert.match(displayDate("2026-11-27", "id"), /27.*2026/);
});
test("keyboard focus stays inside the top confirmation when a detail dialog is underneath", () => {
  const listeners = new Set();
  const cleanups = [];
  let target;
  let doc;
  class Element {
    isConnected = true;
    controls = [];
    owner;
    focus() { doc.activeElement = this; }
    getClientRects() { return [1]; }
    querySelector() { return this.controls[0] || null; }
    querySelectorAll() { return this.controls; }
    closest() { return this.owner; }
    contains(element) { return this.controls.includes(element); }
  }
  doc = {
    body: new Element(), activeElement: null,
    addEventListener: (_name, handler) => listeners.add(handler),
    removeEventListener: (_name, handler) => listeners.delete(handler),
  };
  doc.activeElement = doc.body;
  const { useDialogFocus } = load("_hooks/use-dialog-focus.ts", {
    HTMLElement: Element, document: doc,
    require: () => ({ useRef: () => ({ current: target }), useEffect: (effect) => cleanups.push(effect()) }),
  });
  const parent = new Element(), child = new Element();
  const parentFirst = new Element(), cancel = new Element(), confirm = new Element();
  parentFirst.owner = parent; cancel.owner = child; confirm.owner = child;
  parent.controls = [parentFirst, cancel, confirm];
  child.controls = [cancel, confirm];
  target = parent; useDialogFocus(true);
  target = child; useDialogFocus(true);
  assert.equal(doc.activeElement, cancel);
  confirm.focus();
  for (const listener of listeners) listener({ key: "Tab", shiftKey: false, preventDefault() {} });
  assert.equal(doc.activeElement, cancel);
  for (const listener of listeners) listener({ key: "Tab", shiftKey: true, preventDefault() {} });
  assert.equal(doc.activeElement, confirm);
  for (const cleanup of cleanups.reverse()) cleanup?.();
  assert.equal(listeners.size, 0);
});


test("Finance mobile navigation captures the chosen destination before controlled-select restoration, for every section", () => {
  const source = fs.readFileSync(path.resolve(__dirname, "../src/app/finance/_components/finance-navigation.tsx"), "utf8");
  const { tabs } = load("finance/_lib/finance.ts");
  const jsx = (type, props) => ({ type, props });
  for (const destination of tabs) {
    const target = { value: destination };
    const calls = [];
    const modules = {
      "react/jsx-runtime": { jsx, jsxs: jsx },
      react: { useEffect() {}, useRef: () => ({ current: null }), useState: () => ["", () => { target.value = "journals"; }] },
      "next/link": { default: "link" },
      "lucide-react": { BookOpen: "icon", ChevronDown: "icon", LayoutDashboard: "icon", ListTree: "icon", BarChart3: "icon" },
      "../../_i18n/provider": { useI18n: () => ({ t: (key) => key }) },
      "../_lib/finance": { tabs },
    };
    const context = { exports: {}, require: (name) => { assert.ok(modules[name], name); return modules[name]; } };
    vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, context);
    const tree = context.exports.FinanceNavigation({ tab: "journals", href: (tab) => `/finance?tab=${tab}&from=2026-12-01&page=1`, onNavigate: (url) => calls.push(url) });
    const select = tree.props.children[1].props.children[1];
    select.props.onChange({ target, currentTarget: target });
    assert.equal(calls[0], `/finance?tab=${destination}&from=2026-12-01&page=1`);
    assert.equal(calls.length, 1);
  }
});

test("Void reason modal: open/cancel never writes; OK sends reason and revision; failed save stays open; Unvoid uses its own endpoint", async () => {
  function harness(isVoided=false, saved=true) {
    const state=[],calls=[];let cursor=0;
    const jsx=(type,props)=>({type,props});
    const modules={
      'react/jsx-runtime':{jsx,jsxs:jsx,Fragment:'fragment'},
      react:{useEffect:()=>{},useState:initial=>{const index=cursor++;if(!(index in state))state[index]=typeof initial==='function'?initial():initial;return[state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}];}},
      '../../_components/confirmation-modal':{ConfirmationModal:'confirmation'},
      '../../_components/app-date-input':{AppDateInput:'date'},
      '../../_i18n/provider':{useI18n:()=>({t:key=>key,locale:'id'})},
      '../../_lib/admin-data':{dataProvider:{request:async()=>({events:[]})}},
      '../_lib/finance':{jakartaToday:()=> '2026-12-03',units:BigInt,decimal:String,money:String},
      './finance-confirmation':{useFinanceConfirmation:()=>async()=>true},
    };
    const context={exports:{},crypto:{randomUUID:()=> 'test-key'},require:name=>{assert.ok(modules[name],name);return modules[name];}};
    const source=fs.readFileSync(path.resolve(__dirname,'../src/app/finance/_components/transaction-tools.tsx'),'utf8');
    vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText,context);
    const props={journal:{_id:'j',revision:4,sourceType:'manual',state:'posted',isVoided,lines:[]},accounts:[],canWrite:true,canAdmin:true,busy:false,onSave:async(...args)=>{calls.push(args);return saved;}};
    const render=()=>{cursor=0;return context.exports.TransactionTools(props);};
    const find=(node,type)=>{if(!node)return null;if(Array.isArray(node)){for(const child of node){const match=find(child,type);if(match)return match;}}else if(typeof node==='object'){if(node.type===type)return node;return find(node.props?.children,type);}return null;};
    return{calls,button:()=>find(render(),'button'),modal:()=>find(render(),'confirmation'),reason:value=>find(find(render(),'confirmation'),'textarea').props.onChange({target:{value}})};
  }
  const h=harness();h.button().props.onClick();assert.equal(h.modal().props.isOpen,true);assert.equal(h.modal().props.confirmDisabled,true);assert.equal(h.calls.length,0);
  h.modal().props.onCancel();assert.equal(h.modal().props.isOpen,false);assert.equal(h.calls.length,0);
  h.button().props.onClick();h.reason('Duplicate');h.modal().props.onConfirm();await new Promise(setImmediate);
  assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'/transactions/j/void');assert.equal(h.calls[0][1].revision,4);assert.equal(h.calls[0][1].reason,'Duplicate');assert.equal(h.modal().props.isOpen,false);
  const f=harness(false,false);f.button().props.onClick();f.reason('Try');f.modal().props.onConfirm();await new Promise(setImmediate);assert.equal(f.modal().props.isOpen,true);
  const u=harness(true);u.button().props.onClick();u.reason('Restore');u.modal().props.onConfirm();await new Promise(setImmediate);assert.equal(u.calls[0][0],'/transactions/j/unvoid');
});

