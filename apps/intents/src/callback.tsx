// The entry of /intents/callback (nginx serves callback.html there), where the
// SSO comes back to: the whole app, its chunks listed in the page as scripts,
// so that the browser downloads them as it reads it and keeps them in its
// cache for the next opening. Its first module exchanges the code of the SSO,
// before the app is evaluated.
import '@/features/callbackLoginStart'
import { intentsRedirect } from '@/features/intentsAuth'
import { renderIntentsApp } from './main'

renderIntentsApp({ canSignIn: intentsRedirect !== null })
