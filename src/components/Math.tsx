import katex from "katex";

/**
 * Hien thi van ban co cong thuc: $...$ (inline) va $$...$$ (khoi).
 * Van ban thuong di qua React (tu escape); chi phan KaTeX tao ra moi la HTML.
 */
export function MathText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/(\$\$[^$]+\$\$|\$[^$\n]+\$)/g);
  return (
    <span className={className}>
      {parts.map((p, i) => {
        const display = p.startsWith("$$") && p.endsWith("$$") && p.length > 4;
        const inline = !display && p.startsWith("$") && p.endsWith("$") && p.length > 2;
        if (!display && !inline) return <span key={i}>{p}</span>;
        const html = katex.renderToString(p.slice(display ? 2 : 1, display ? -2 : -1), {
          displayMode: display, throwOnError: false, trust: false, output: "html",
        });
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}
