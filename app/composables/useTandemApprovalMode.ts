const STATE_KEY = 'tandem:approve-all-mode'
const STORAGE_KEY = 'tandem:approve-all-mode'

/**
 * Persisted "approve all canvas edits" mode for the chat rail.
 * Defaults to on — Tandem is a design editor pair. Turn off to gate each write.
 * Server can force gates with TANDEM_REQUIRE_APPROVAL=1.
 */
export function useTandemApprovalMode() {
  const { data: health } = useFetch<{ agent?: { requireApproval?: boolean } }>('/api/health')

  const approveAll = useState<boolean>(STATE_KEY, () => true)

  if (import.meta.client) {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw === '0' || raw === 'false') approveAll.value = false
    else if (raw === '1' || raw === 'true') approveAll.value = true
  }

  watch(
    () => health.value?.agent?.requireApproval,
    (required) => {
      if (required) approveAll.value = false
    },
    { immediate: true }
  )

  watch(approveAll, (value) => {
    if (import.meta.client) {
      localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
    }
  })

  function toggleApproveAll() {
    approveAll.value = !approveAll.value
  }

  return {
    approveAll,
    toggleApproveAll
  }
}
