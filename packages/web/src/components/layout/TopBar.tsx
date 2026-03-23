interface TopBarProps {
  title?: string | undefined;
  actions?: React.ReactNode | undefined;
}

export function TopBar({ title, actions }: TopBarProps) {
  return (
    <header className="flex-shrink-0 h-12 flex items-center justify-between px-6 border-b border-gray-800 bg-gray-950">
      {title && (
        <h1 className="text-sm font-semibold text-gray-100">{title}</h1>
      )}
      {actions && (
        <div className="flex items-center gap-2 ml-auto">{actions}</div>
      )}
    </header>
  );
}
