// The scripts of /intents/callback (nginx serves callback.html there), where the
// SSO comes back to: the whole app, its chunks listed in the page, so that the
// browser downloads them as it reads it and keeps them in its cache for the
// next opening. It renders nothing: the page runs the entry of /intents
// (index.tsx) first, which exchanges the code of the SSO while they download,
// then renders the app.
import './main'
