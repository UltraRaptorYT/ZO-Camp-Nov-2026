export default function Home() {
  return (
    <main style={{ maxWidth: 720, margin: "4rem auto", padding: "0 1.5rem", fontFamily: "system-ui, sans-serif", lineHeight: 1.6 }}>
      <h1>Camp Handbook</h1>
      <p>Download the handbook or ask the Telegram bot a question. The bot answers from the handbook and shares the cited PDF page when available.</p>
      <p>
        <a
          href="/ZO%20Nov%2726%20Camp%20Handbook.pdf"
          download
          style={{ display: "inline-block", padding: "0.75rem 1rem", borderRadius: 8, background: "#173b65", color: "white", fontWeight: 600, textDecoration: "none" }}
        >
          Download the handbook (PDF)
        </a>
      </p>
      <p>Open the bot in Telegram and send <code>/start</code> to begin.</p>
    </main>
  );
}
