// The Breakdown graffiti wordmark. size is the font size in px; styles live in brand.css.
export default function Wordmark({ size = 44, className = "" }) {
  return (
    <h1 className={`logo ${className}`} style={{ fontSize: size }} aria-label="Breakdown">
      Breakdown<i /><i /><i />
    </h1>
  );
}
