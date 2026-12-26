"use client"

import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4 text-[#4DCD5E]" />,
        info: <InfoIcon className="size-4 text-[#2AABEE]" />,
        warning: <TriangleAlertIcon className="size-4 text-[#F5B041]" />,
        error: <OctagonXIcon className="size-4 text-[#E53935]" />,
        loading: <Loader2Icon className="size-4 animate-spin text-[#2AABEE]" />,
      }}
      style={
        {
          "--normal-bg": "#1E2C3A",
          "--normal-text": "#F5F5F5",
          "--normal-border": "#242F3D",
          "--border-radius": "0.75rem",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
