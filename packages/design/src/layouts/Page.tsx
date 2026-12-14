interface PageProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export function Page(props: PageProps) {
  const { children, className, style } = props;

  return (
    <div
      style={style}
      className={`relative lg:col-start-2 row-start-1 w-full min-w-0 min-h-full overflow-x-clip
      p-(--layout-padding)
      ${className}`}
    >
      {children}
    </div>
  );
}
