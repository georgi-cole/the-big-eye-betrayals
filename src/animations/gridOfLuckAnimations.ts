import type { Variants } from 'framer-motion'

export const boxVariants = {
  idle: { opacity: 1, scale: 1 },
  hover: { scale: 1.02, transition: { duration: 0.18 } },
  press: { scale: 0.98, transition: { duration: 0.12 } },
  locked: { opacity: 0.55, scale: 1, transition: { duration: 0.18 } },
  opened: { opacity: 0.9, scale: 1, transition: { duration: 0.2 } },
} satisfies Variants

export const boxOpenSequence: Variants = {
  reveal: {
    opacity: [0.65, 1],
    transition: { duration: 0.22, ease: 'easeOut' },
  },
  settle: { opacity: 1 },
}
