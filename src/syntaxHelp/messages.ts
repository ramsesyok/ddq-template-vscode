/** 記法ヘルプの Webview と拡張のやりとり。記入例の本文は渡さず、項目の ID だけを送る */

export type FromSyntaxHelp = { type: 'ready' } | { type: 'insert'; id: string } | { type: 'copy'; id: string };

export type ToSyntaxHelp = { type: 'status'; message: string; error?: boolean };
