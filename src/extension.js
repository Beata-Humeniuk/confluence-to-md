const vscode = require('vscode');
const { fetchPageCommand } = require('./editor/fetchCommand');
const { publishPageCommand } = require('./editor/publishCommand');
const { pullPageCommand } = require('./editor/pullCommand');
const { handlePreviewUri } = require('./editor/previewActions');
const { provideDocumentLinks, openPageLinkCommand } = require('./editor/documentLinks');
const { previewButtons } = require('./core/previewButton');
const { tableSpans } = require('./core/tableSpans');
const { panels } = require('./core/panels');
const { tocMacro } = require('./core/tocMacro');
const { PAGE_DIFF_SCHEME, pageDiffContentProvider } = require('./editor/pageDiff');
const { registerVisualEditor, openVisualEditorCommand, openMarkdownSourceCommand } = require('./editor/visualEditor');
const { initCredentials, setTokenCommand } = require('./editor/credentials');

function activate(context) {
  initCredentials(context);
  context.subscriptions.push(
    vscode.commands.registerCommand('confluenceToMd.fetchPage', fetchPageCommand),
    vscode.commands.registerCommand('confluenceToMd.publishPage', publishPageCommand),
    vscode.commands.registerCommand('confluenceToMd.setToken', setTokenCommand),
    vscode.commands.registerCommand('confluenceToMd.pullPage', pullPageCommand),
    vscode.commands.registerCommand('confluenceToMd.openPageLink', (target) => openPageLinkCommand(target)),
    vscode.commands.registerCommand('confluenceToMd.openVisualEditor', openVisualEditorCommand),
    vscode.commands.registerCommand('confluenceToMd.openMarkdownSource', openMarkdownSourceCommand),
    registerVisualEditor(context),
    vscode.languages.registerDocumentLinkProvider({ language: 'markdown' }, { provideDocumentLinks }),
    vscode.window.registerUriHandler({ handleUri: handlePreviewUri }),
    vscode.workspace.registerTextDocumentContentProvider(PAGE_DIFF_SCHEME, pageDiffContentProvider)
  );
  return {
    extendMarkdownIt: (md) => previewButtons(tocMacro(panels(tableSpans(md))),
      { uriScheme: vscode.env.uriScheme, extensionId: context.extension.id })
  };
}

function deactivate() {}

module.exports = { activate, deactivate };
