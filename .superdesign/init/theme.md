# Theme

## Compact tokens

- Font: Inter/system sans-serif
- Canvas `#F5F7F4`, surface `#FFFFFF`
- Ink `#18352B`, secondary `#52665F`, line `#DCE4DF`
- Brand `#176B4D`, hover `#11543C`, pale `#E7F3ED`
- Warning `#B56A16` / `#FFF4E3`; danger `#B33A3A` / `#FDECEC`
- Radius: 10px controls, 18px panels; shadow `0 12px 36px rgba(22,53,43,.06)`
- Responsive breakpoint: 900px

## Raw source

The complete global theme is `frontend/src/styles.css`. Core declarations:

```css
:root{font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;color:#18352b;background:#f5f7f4}
*{box-sizing:border-box}
body{margin:0;min-width:320px;min-height:100vh}
.panel{background:#fff;border:1px solid #dce4df;border-radius:18px;box-shadow:0 12px 36px rgba(22,53,43,.06)}
button{border:0;border-radius:10px;padding:11px 15px;background:#176b4d;color:#fff;font-weight:600}
input,select{border:1px solid #cfdad4;border-radius:10px;padding:11px 12px;background:#fff;color:#18352b}
@media(max-width:900px){main{grid-template-columns:1fr;padding:14px}}
```

