import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** 모바일에서 확대되지 않도록 작은 화면은 16px */
export const inputClass =
  'w-full rounded-md border border-line bg-raised px-2.5 text-base text-ink placeholder:text-ink-3 outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20 md:text-sm'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(inputClass, 'h-9', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(inputClass, 'resize-none py-2 leading-relaxed', className)} {...props} />
}
