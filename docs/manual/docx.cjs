const fs = require('fs'), path = require('path');
const { Document, Packer, Paragraph, TextRun, ImageRun, HeadingLevel, AlignmentType, LevelFormat, Footer, PageNumber } = require('docx');
const [input, output] = process.argv.slice(2);
const c = JSON.parse(fs.readFileSync(input, 'utf8'));
const lists = [];
const body = [new Paragraph({ heading: HeadingLevel.TITLE, text: c.titulo }), new Paragraph({ text: c.intro })];
lists.push({ reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] });
body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, text: 'Contenido' }));
c.secciones.forEach(([t], i) => body.push(new Paragraph({ text: `${i + 1}. ${t}`, spacing: { after: 20 } })));
c.secciones.forEach(([titulo, bloques], i) => {
  body.push(new Paragraph({ heading: HeadingLevel.HEADING_1, text: `${i + 1}. ${titulo}` }));
  for (const [tipo, v] of bloques) {
    if (tipo === 'p') body.push(new Paragraph({ text: v }));
    if (tipo === 'h') body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, text: v }));
    if (tipo === 'b') v.forEach(x => body.push(new Paragraph({ text: x, numbering: { reference: 'bul', level: 0 } })));
    if (tipo === 'l') {
      const ref = `n${lists.length}`;
      lists.push({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 360 } } } }] });
      v.forEach(x => body.push(new Paragraph({ text: x, numbering: { reference: ref, level: 0 } })));
    }
    if (tipo === 'img') body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'jpg',
      data: fs.readFileSync(path.join(__dirname, 'img', `${v}.jpg`)), transformation: { width: 195, height: 380 },
      altText: { title: v, description: `Captura: ${titulo}`, name: v } })] }));
  }
});
const heading = size => ({ run: { font: 'Arial', size, bold: true, color: '1F6F5C' }, paragraph: { spacing: { before: 240, after: 120 }, keepNext: true } });
const doc = new Document({
  styles: { default: { document: { run: { font: 'Arial', size: 22 }, paragraph: { spacing: { after: 100 } } }, title: heading(34), heading1: heading(27), heading2: heading(23) } },
  numbering: { config: lists },
  sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
    children: body }],
});
Packer.toBuffer(doc).then(b => fs.writeFileSync(output, b));
