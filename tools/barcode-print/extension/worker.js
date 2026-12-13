const erp = 'https://dns500.residuesolution.io';
const authorize = 'https://dns500api.residuesolution.io/api/v1/inventory/barcode-printer/access';
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (sender.origin !== erp || sender.frameId !== 0 ||
      !['list', 'test', 'save', 'print', 'profile'].includes(message?.operation)) return false;
  (async () => {
    const response = await fetch(['print','profile'].includes(message.operation) ? authorize.replace('/access','/print-access') : authorize, {
      headers: { Authorization: message.authorization }, credentials: 'omit',
      redirect: 'error', cache: 'no-store'
    });
    if (!response.ok || (await response.json()).data?.allowed !== true)
      throw Error('This ERP user is not authorized for the printer operation.');
    const { operation, queue, width, height, image } = message;
    return chrome.runtime.sendNativeMessage('io.dns500.barcode', { operation, queue, width, height, image });
  })().then(reply, error => reply({ error: error.message }));
  return true;
});