/**
 * 渲染一段内联 SVG 字符串（Phosphor core 的 Light 图标，fill=currentColor 跟随文字颜色）。
 * 不传 size 时撑满父元素，方便按比例缩放。
 */
export function Svg({ svg, size, className = '', label }: { svg: string; size?: number; className?: string; label?: string }) {
  return (
    <span
      className={`svg ${className}`}
      style={size ? { width: size, height: size } : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
