// The Orange extension for VS Code: a Run button, help when you hover over Orange words,
// and suggestions as you type. (Colours come from syntaxes/, snippets from snippets/.)
const vscode = require('vscode');
const path = require('path');
const DOCS = require('./docs.json'); // made from src/docs.js by scripts/build-vscode.mjs

const LANGS = ['orange', 'orangeplus'];
let terminal = null;

function quote(file) {
  // works in zsh, bash, PowerShell and Command Prompt
  return process.platform === 'win32' ? `"${file}"` : `'${file.replace(/'/g, `'\\''`)}'`;
}

async function run(uri) {
  const editor = vscode.window.activeTextEditor;
  const doc = uri ? await vscode.workspace.openTextDocument(uri) : editor && editor.document;
  if (!doc || !LANGS.includes(doc.languageId)) {
    vscode.window.showInformationMessage('Open a .orange or .orangeplus file to run it.');
    return;
  }
  if (doc.isUntitled) {
    vscode.window.showInformationMessage('Save the file first (for example as hello.orange), then press Run.');
    await vscode.commands.executeCommand('workbench.action.files.saveAs');
    return;
  }
  if (doc.isDirty) await doc.save();
  if (!terminal || terminal.exitStatus !== undefined) terminal = vscode.window.createTerminal({ name: 'Orange' });
  terminal.show(true);
  const file = doc.uri.fsPath;
  terminal.sendText(`cd ${quote(path.dirname(file))}`);
  terminal.sendText(`orange ${quote(path.basename(file))}`);
}

function wordAt(doc, pos) {
  const range = doc.getWordRangeAtPosition(pos, /[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?/);
  if (!range) return null;
  const text = doc.getText(range);
  // which part was hovered: "math" or "random" in math.random
  const [owner, member] = text.split('.');
  const dot = doc.offsetAt(range.start) + owner.length;
  const onMember = member && doc.offsetAt(pos) > dot;
  return { owner, member: onMember ? member : null, range };
}

function hover(doc, pos) {
  const w = wordAt(doc, pos);
  if (!w) return null;
  const md = new vscode.MarkdownString();
  if (w.member && DOCS.members[w.owner] && DOCS.members[w.owner][w.member]) {
    const m = DOCS.members[w.owner][w.member];
    md.appendCodeblock(m.sig, 'orange');
    md.appendMarkdown(m.summary);
  } else if (DOCS.keywords[w.owner]) {
    const k = DOCS.keywords[w.owner];
    md.appendMarkdown(`**${w.owner}**: ${k.summary}`);
    if (k.example) md.appendCodeblock(k.example, 'orange');
  } else return null;
  return new vscode.Hover(md, w.range);
}

function completions(doc, pos) {
  const before = doc.lineAt(pos.line).text.slice(0, pos.character);
  const dotted = /([A-Za-z_][A-Za-z0-9_]*)\.[A-Za-z_0-9]*$/.exec(before);
  if (dotted) {
    const members = DOCS.members[dotted[1]];
    if (!members) return [];
    return Object.entries(members).map(([name, m]) => {
      const item = new vscode.CompletionItem(name, /\(/.test(m.sig) ? vscode.CompletionItemKind.Method : vscode.CompletionItemKind.Property);
      item.detail = m.sig;
      item.documentation = m.summary;
      if (/\(\)$/.test(m.sig)) item.insertText = new vscode.SnippetString(`${name}()`);
      else if (/\(/.test(m.sig)) item.insertText = new vscode.SnippetString(`${name}($0)`);
      return item;
    });
  }
  return Object.entries(DOCS.keywords).map(([name, k]) => {
    const item = new vscode.CompletionItem(name, vscode.CompletionItemKind.Keyword);
    item.detail = 'Orange';
    item.documentation = new vscode.MarkdownString(k.summary + (k.example ? '\n\n```orange\n' + k.example + '\n```' : ''));
    if (k.snippet) item.insertText = new vscode.SnippetString(k.snippet);
    return item;
  });
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand('orange.run', run),
    vscode.window.onDidCloseTerminal((t) => { if (t === terminal) terminal = null; }),
  );
  for (const language of LANGS) {
    context.subscriptions.push(vscode.languages.registerHoverProvider(language, { provideHover: hover }));
  }
  // Orange+ is Python too, so only Orange gets word suggestions (Python has its own extensions)
  context.subscriptions.push(vscode.languages.registerCompletionItemProvider('orange', { provideCompletionItems: completions }, '.'));
}

function deactivate() {}

module.exports = { activate, deactivate, _test: { hover, completions, quote, run } };
