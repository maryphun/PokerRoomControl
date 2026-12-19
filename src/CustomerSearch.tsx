export function CustomerSearch({ query, onChange }: { query: string; onChange: (value: string) => void }) {
  return (
    <label className="search">
      <span className="search-icon" aria-hidden="true" />
      <input
        aria-label="ニックネーム・顧客コードで検索"
        type="search"
        placeholder="検索"
        value={query}
        onChange={event => onChange(event.currentTarget.value)}
      />
    </label>
  );
}
