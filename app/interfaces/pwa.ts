export type PwaInstallState =
  | 'idle'
  | 'available'
  | 'ios-manual'
  | 'installed'
  | 'unsupported'

export interface PwaInstallButtonProps {
  labelKey?: string
  size?: 'sm' | 'md' | 'lg'
  variant?: 'primary' | 'secondary' | 'ghost'
  block?: boolean
}

export interface PwaInstallSectionProps {
  titleKey?: string
  descriptionKey?: string
}
