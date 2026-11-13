export const useRevealOnScroll = (rootMargin = '0px 0px -8% 0px') => {
  const bindReveal = (root?: ParentNode | null) => {
    if (!import.meta.client) {
      return
    }

    const scope = root || document
    const nodes = Array.from(
      scope.querySelectorAll<HTMLElement>('.reveal-on-scroll:not([data-reveal-bound])')
    )

    if (!nodes.length) {
      return
    }

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((node) => {
        node.classList.add('is-visible')
        node.dataset.revealBound = 'true'
      })
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) {
            return
          }

          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        })
      },
      {
        threshold: 0.12,
        rootMargin
      }
    )

    nodes.forEach((node, index) => {
      node.dataset.revealBound = 'true'
      node.style.transitionDelay = `${Math.min(index * 60, 360)}ms`
      observer.observe(node)
    })
  }

  return {
    bindReveal
  }
}
