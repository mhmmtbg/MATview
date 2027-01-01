const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..', 'src') + '/';
const strip = s => s.replace(/if \(typeof module !== 'undefined'\) module\.exports = \w+;\n/g, '');
let ml = ''; for (let i = 1; i <= 11; i++) ml += strip(fs.readFileSync(R + 'mlab' + i + '.js', 'utf8')) + '\n'; let s = ''; for (const f of ['sim1.js', 'sim2.js', 'sim3.js', 'sim4.js', 'simc.js', 'simc2.js', 'sim5.js', 'sim6.js', 'sim7.js', 'sim8.js', 'sim9.js', 'sim10.js']) if (fs.existsSync(R + f)) s += strip(fs.readFileSync(R + f, 'utf8')) + '\n';
module.exports = new Function(ml + s + ';return {MLAB, SIM};')();
