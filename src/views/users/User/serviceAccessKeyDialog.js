import { h } from 'vue'
import { ElButton, ElMessageBox } from 'element-plus'

// Mostra o Access Key e o Secret uma unica vez apos criar/converter uma conta de servico
export function showServiceAccessKeyDialog(vm, serviceAccessKey) {
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      vm.$message.success(vm.$t('CopySuccess'))
    } catch (err) {
      vm.$message.error(vm.$t('CopyFailed'))
    }
  }

  const row = (label, value) =>
    h('div', { style: { marginBottom: '12px' } }, [
      h('div', { style: { marginBottom: '4px', fontWeight: 600 } }, label),
      h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
        h('code', { style: { flex: 1, wordBreak: 'break-all', padding: '4px 8px' } }, value),
        h(ElButton, { size: 'small', onClick: () => copy(value) }, () => vm.$t('Copy'))
      ])
    ])

  ElMessageBox({
    title: vm.$t('ServiceAccessKeyTitle'),
    type: 'warning',
    message: h('div', [
      row(vm.$t('ServiceAccessKeyId'), serviceAccessKey.id),
      row(vm.$t('ServiceSecretKey'), serviceAccessKey.secret),
      h(
        'p',
        { style: { color: 'var(--el-color-danger)', margin: 0 } },
        vm.$t('ServiceSecretKeyWarning')
      )
    ]),
    showClose: false,
    showCancelButton: false,
    closeOnClickModal: false,
    closeOnPressEscape: false,
    confirmButtonText: vm.$t('ServiceAccessKeyAck')
  }).catch(() => {})
}
