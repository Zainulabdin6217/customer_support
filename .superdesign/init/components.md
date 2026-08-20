# Shared components

The current frontend is intentionally self-contained in `frontend/src/App.tsx` and has no shared
component directory. The reusable empty-state primitive is:

```tsx
function Empty({icon,title,text}:{icon:ReactNode;title:string;text:string}) {
  return <div className="empty"><span>{icon}</span><strong>{title}</strong><p>{text}</p></div>
}
```

