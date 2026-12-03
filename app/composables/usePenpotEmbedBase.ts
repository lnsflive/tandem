import { resolvePenpotEmbedBase } from '~/utils/penpotEmbed'

/**
 * Base URL for the Penpot iframe (may be same-origin /penpot when proxied).
 */
export function usePenpotEmbedBase(
  remoteBaseUrl: Ref<string>,
  proxyPath: Ref<string> = ref('')
) {
  const config = useRuntimeConfig()

  const effectiveProxyPath = computed(
    () => proxyPath.value || String(config.public.penpotProxyPath ?? '')
  )

  const embedBaseUrl = computed(() => {
    if (!remoteBaseUrl.value) return ''
    return resolvePenpotEmbedBase({
      designToolBaseUrl: remoteBaseUrl.value,
      proxyPath: effectiveProxyPath.value,
      origin: import.meta.client ? window.location.origin : ''
    })
  })

  const isProxied = computed(() => Boolean(effectiveProxyPath.value))

  return { embedBaseUrl, isProxied, proxyPath: effectiveProxyPath }
}
