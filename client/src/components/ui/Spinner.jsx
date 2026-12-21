export function Spinner({ size = 'md', light = false, label = 'Loading' }) {
  const classes = ['spinner', size === 'sm' ? 'spinner-sm' : '', light ? 'spinner-light' : '']
    .filter(Boolean)
    .join(' ');
  return <span className={classes} role="status" aria-label={label} />;
}

export function PageLoader({ message = 'Loading…' }) {
  return (
    <div className="page-loader">
      <Spinner />
      <span>{message}</span>
    </div>
  );
}

