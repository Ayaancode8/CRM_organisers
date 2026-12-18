// Adapted from the shadcn/ui New York registry.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { clsx as cn } from "clsx"
import { Slot } from "radix-ui"

const buttonVariants = cva("ui-button", {
  variants: {
    variant: { default: "ui-primary", destructive: "ui-destructive", outline: "ui-outline", secondary: "ui-secondary", ghost: "ui-ghost", link: "ui-link" },
    size: { default: "", sm: "ui-small", icon: "ui-icon" },
  },
  defaultVariants: { variant: "default", size: "default" },
})

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      type={asChild ? undefined : "button"}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
