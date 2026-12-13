// AI 設定區：留空 API_KEY 就會自動使用本地情緒引擎（Fallback）。
// 相容 OpenAI Chat Completions 格式。注意：前端放金鑰會公開，正式環境請改走自己的後端代理。
window.CONFIG = {
  API_ENDPOINT: '',   // 例：'https://api.openai.com/v1/chat/completions'
  API_KEY: '',
  MODEL: 'gpt-4o-mini',
  TIMEOUT_MS: 8000
};
