# Layouts

## App shell

- Source: `frontend/src/App.tsx`
- Description: Sticky product header, responsive two-column customer workspace, and backend link
  footer. The complete page and shell are implemented together in the default export `App`.

```tsx
return <div className="app-shell">
  <header>Transaction Assistant brand and live API connection status</header>
  <main>
    <section className="chat panel">Customer conversation and agent actions</section>
    <aside>Customer selection, transactions, and support cases</aside>
  </main>
  <footer>Backend documentation link</footer>
</div>;
```

