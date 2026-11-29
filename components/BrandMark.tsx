import KampusLogo from './KampusLogo';

type Props = { size?: 'sm' | 'md' | 'lg'; className?: string; showText?: boolean };
const sizes = { sm: ['h-7', 'text-base'], md: ['h-10', 'text-xl'], lg: ['h-16', 'text-3xl'] } as const;
/** Reuses the original tree artwork and the existing Kampus wordmark styling. */
export default function BrandMark({ size = 'md', className = '', showText = true }: Props) {
  return <span className={`inline-flex items-center gap-2 whitespace-nowrap ${className}`} aria-label="Kampus">
    <span aria-hidden="true"><KampusLogo className={`${sizes[size][0]} w-auto`} /></span>
    {showText && <span aria-hidden="true" className={`${sizes[size][1]} font-black tracking-tight text-white`}>KAMPUS<span className="text-pine">.</span></span>}
  </span>;
}
