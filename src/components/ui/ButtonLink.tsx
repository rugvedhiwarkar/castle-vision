import { Link, type LinkProps } from 'react-router'
import { cx } from '@/lib/cx'
import styles from './Button.module.css'

export interface ButtonLinkProps extends LinkProps {
  variant?: 'primary' | 'secondary'
  block?: boolean
}

/** A router link styled as a {@link Button}, for navigation actions. */
export function ButtonLink({ variant = 'secondary', block = false, className, ...rest }: ButtonLinkProps) {
  return <Link className={cx(styles.button, styles[variant], block && styles.block, className)} {...rest} />
}
