export default function Wordmark({ as = 'span', size = 16, className = '', style, ...rest }) {
  const Tag = as
  return (
    <Tag
      className={`font-pixel text-primary leading-none ${className}`}
      style={{ fontSize: typeof size === 'number' ? `${size}px` : size, ...style }}
      {...rest}
    >
      FINE
    </Tag>
  )
}
