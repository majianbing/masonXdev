// Login page has its own layout — no sidebar shell.
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
