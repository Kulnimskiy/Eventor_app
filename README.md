# Eventor Mini App

Telegram Mini App for Eventor reminders, fundraisings, and sent reel links.

Open it from the bot with **Open Eventor App**. The frontend talks to the Eventor API and authenticates with Telegram `initData`.

Set the API URL in `config.js`:

```js
window.EVENTOR_CONFIG = {
    apiBase: "http://127.0.0.1:8000",
};
```

For local UI checks, serve this folder over HTTP, for example:

```bash
python3 -m http.server 8080
```
