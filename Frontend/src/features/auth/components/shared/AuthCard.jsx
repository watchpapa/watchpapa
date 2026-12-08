// The one auth form shell (login, register, verify, forgot, reset, complete
// profile all use it): the title on its rule, then the form on the page itself.
function AuthCard({ title, subtitle, children, footer, ...formProps }) {
  const Tag = formProps.onSubmit ? "form" : "div";
  return (
    <Tag noValidate={formProps.onSubmit ? true : undefined} className="w-full" {...formProps}>
      {(title || subtitle) && (
        <header className="mb-6 border-b-2 border-ink pb-3">
          {title && <h1 className="text-3xl font-black leading-tight tracking-tight text-white sm:text-4xl">{title}</h1>}
          {subtitle && <p className="mt-1.5 text-sm text-text-dim">{subtitle}</p>}
        </header>
      )}
      {children}
      {footer && <div className="mt-6 border-t border-border pt-4 text-sm text-text-dim">{footer}</div>}
    </Tag>
  );
}

export default AuthCard;
