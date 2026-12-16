export default function Card({ as = 'div', className = '', children, ...rest }) {
  const Tag = as
  return (
    <Tag className={`ui-card bg-surface rounded-card p-5 shadow-card ${className}`} {...rest}>
      {children}
    </Tag>
  )
}
