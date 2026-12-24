// Тести мають брати код із робочої теки: сервер на порту міг лишитися від іншої копії (reuseExistingServer), і тоді прогін перевіряє чужий код.
const fs = require('node:fs');
const path = require('node:path');
module.exports = async (config) => {
  const base = (config.projects[0] && config.projects[0].use && config.projects[0].use.baseURL) || config.use.baseURL;
  const served = await (await fetch(base + '/index.html', { cache: 'no-store' })).text();
  const local = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const ver = s => (s.match(/APP_VERSION = '([^']+)'/) || [])[1];
  if (ver(served) !== ver(local) || served !== local) {
    throw new Error('Сервер ' + base + ' віддає не той код (APP_VERSION ' + ver(served) + ', у теці ' + ver(local) + '). Зупиніть старий сервер на цьому порту.');
  }
};
