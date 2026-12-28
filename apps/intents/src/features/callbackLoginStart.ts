import { startPendingCallbackLogin } from './callbackLogin'

// Imported first by the entry of the callback (callback.tsx): the exchange of
// the code starts before the modules of the app are evaluated
startPendingCallbackLogin()
