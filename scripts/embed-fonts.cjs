const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const fonts = require('../src/shared/fonts.json');
const chunks = [], seen = new Set();
for (const { package: family, alias, weights } of fonts) {
    const directory = path.join(root, 'node_modules', '@fontsource', family);
    chunks.push(`/* ${family}:\n${fs.readFileSync(path.join(directory, 'LICENSE'), 'utf8').replaceAll('*/', '* /')}\n*/`);
    for (const weight of weights) {
        const css = fs.readFileSync(path.join(directory, `${weight}.css`), 'utf8');
        // Include every language subset and retain its unicode range and weight declarations.
        for (const face of css.matchAll(/@font-face\s*\{[^}]+\}/g)) {
            let block = face[0].replace(/font-family\s*:[^;]+;/, `font-family: '${alias}';`)
                .replace(/url\((['"]?)([^)'"\s]+)\1\)\s*format\(['"]woff['"]\),?\s*/g, '');
            block = block.replace(/url\((['"]?)([^)'"\s]+\.woff2)\1\)/g, (_, _quote, file) => `url(data:font/woff2;base64,${fs.readFileSync(path.resolve(directory, file)).toString('base64')})`);
            block = block.replace(/,\s*;/g, ';');
            if (!seen.has(block)) { seen.add(block); chunks.push(block); }
        }
    }
}
fs.writeFileSync(path.join(root, 'src/overlay/generated-fonts.ts'), `// Generated from pinned, OFL-licensed build dependencies. Do not edit.\nexport const fontCss = ${JSON.stringify(chunks.join('\n'))};\n`);
console.log(`Embedded ${fonts.length} font families (${seen.size} font faces), with licenses.`);
