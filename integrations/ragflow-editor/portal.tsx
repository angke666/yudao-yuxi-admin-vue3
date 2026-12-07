import React from 'react'
import { Portal as UpstreamPortal } from '__upstream_radix_portal__'
import { getPortal } from './transport'
export const Portal = React.forwardRef<HTMLElement, React.ComponentProps<typeof UpstreamPortal>>(
  (props, ref) => <UpstreamPortal {...props} ref={ref} container={props.container || getPortal()} />
)
export const Root = Portal
