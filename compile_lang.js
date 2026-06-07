const fs = require('fs');
let appJsx = fs.readFileSync('src/App.jsx', 'utf8');
const lang = JSON.parse(fs.readFileSync('public/lang/english.json', 'utf8')).translation;

function escapeRegex(str) { 
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); 
}

for (const [key, val] of Object.entries(lang)) {
  if (val.trim() === '') continue;
  
  
  const contentRe = new RegExp(`>(\\s*)${escapeRegex(val)}(\\s*)<`, 'g');
  appJsx = appJsx.replace(contentRe, `>$1{t("${key}", "${val}")}$2<`);

  
  const titleRe = new RegExp(`title="${escapeRegex(val)}"`, 'g');
  appJsx = appJsx.replace(titleRe, `title={t("${key}", "${val}")}`);

  
  const placeholderRe = new RegExp(`placeholder="${escapeRegex(val)}"`, 'g');
  appJsx = appJsx.replace(placeholderRe, `placeholder={t("${key}", "${val}")}`);

  
}

fs.writeFileSync('src/App.jsx', appJsx);
console.log('Done replacement.');
