<template>
  <div v-loading="loading">
    <GenericCreateUpdatePage
      v-bind="{ ...$data, ...$attrs }"
      v-if="!loading"
      class="user-create-update"
      @get-object-done="afterGetUser"
      @submit-success="onSubmitSuccess"
    />
  </div>
</template>

<script lang="jsx">
import store from '@/store'
import { mapGetters } from 'vuex'
import { Select2 } from '@/components'
import { GenericCreateUpdatePage } from '@/layout/components'
import {
  PhoneInput,
  ResetMFAButton,
  ResourceSelect,
  Switcher,
  UserPassword
} from '@/components/Form/FormFields'
import rules from '@/components/Form/DataForm/rules'
import { MFALevel, MFASystemSetting } from '../const'
import { showServiceAccessKeyDialog } from './serviceAccessKeyDialog'

// Texto de ajuda exibido quando a conta e de servico
const ServiceAccountTip = {
  render() {
    return <p class="service-account-tip">{this.$t('ServiceAccountHelpText')}</p>
  }
}

export default {
  components: {
    GenericCreateUpdatePage
  },
  data() {
    const roleManage = this.$t('RoleManage')
    return {
      loading: true,
      initial: {
        need_update_password: true,
        system_roles: [],
        org_roles: [],
        is_service_account: false,
        expire_account: true,
        expire_password: true
      },
      user: {
        can_public_key_auth: false
      },
      fields: [
        [this.$t('Basic'), ['name', 'username', 'email', 'groups']],
        [
          this.$t('Authentication'),
          [
            'is_service_account',
            'service_account_tip',
            'password_strategy',
            'update_password',
            'password',
            'need_update_password',
            'mfa_level',
            'mfa_reset',
            'source'
          ]
        ],
        [
          this.$t('Secure'),
          [
            'system_roles',
            'org_roles',
            'is_active',
            'expire_account',
            'expire_password',
            'date_expired'
          ]
        ],
        [this.$t('Other'), ['phone', 'comment']]
      ],
      url: '/api/v1/users/users/',
      fieldsMeta: {
        name: {
          uniqueCheck: true
        },
        username: {
          uniqueCheck: true,
          el: {
            autocomplete: 'off'
          }
        },
        // Tipo de conta: conta nominal ou conta de servico
        is_service_account: {
          type: 'radio-group',
          label: this.$t('AccountType'),
          options: [
            { label: this.$t('NominalUser'), value: false },
            { label: this.$t('ServiceAccount'), value: true }
          ],
          on: {
            change: ([value], updateForm) => {
              if (value) {
                // Conta de servico nao expira por padrao
                updateForm({ expire_account: false, expire_password: false })
              } else if (!this.$context.get('id')) {
                updateForm({ expire_account: true, expire_password: true })
              }
            }
          }
        },
        // Pseudo-field: texto de ajuda da conta de servico, nunca enviado
        service_account_tip: {
          label: '',
          component: ServiceAccountTip,
          hidden: (formValue) => !formValue.is_service_account
        },
        password_strategy: {
          hidden: (formValue) => {
            return (
              this.$context.get('id') ||
              formValue.source !== 'local' ||
              formValue.is_service_account
            )
          }
        },
        mfa_level: {
          disabled: false,
          // Conta de servico nao usa MFA
          hidden: (formValue) => !!formValue.is_service_account
        },
        // Pseudo-field: a Reset MFA button, not a model value (never submitted)
        mfa_reset: {
          label: '',
          component: ResetMFAButton,
          hidden: (formValue) => !this.$context.get('id') || !!formValue.is_service_account,
          el: {
            userId: '',
            disabled: true,
            tip: ''
          }
        },
        email: {
          rules: [rules.EmailCheck, rules.Required],
          uniqueCheck: true
        },
        update_password: {
          label: this.$t('ChangePassword'),
          type: 'checkbox',
          hidden: (formValue) => {
            if (formValue.is_service_account) {
              return true
            }
            if (formValue.update_password) {
              return true
            }
            return formValue.source !== 'local' || this.$context.get('action') !== 'update'
          }
        },
        password: {
          component: UserPassword,
          hidden: (formValue) => {
            if (formValue.source !== 'local' || formValue.is_service_account) {
              return true
            }
            if (formValue.password_strategy === 'custom' || formValue.update_password) {
              return false
            }
            return true
          },
          el: {
            autocomplete: 'new-password',
            required: false,
            userIsOrgAdmin: false
          }
        },
        need_update_password: {
          label: this.$t('ResetPasswordNextLogin'),
          // A single boolean toggle, using the built-in type: 'checkbox' directly (same as
          // update_password above). For checkboxes, render-form-item's valueProp returns
          // undefined so :value isn't passed through (avoiding el-checkbox mistaking the
          // form value for a group label and getting stuck), and normalizes the value to a
          // boolean based on target.checked.
          type: 'checkbox',
          hidden: (formValue) => {
            if (formValue.source !== 'local' || formValue.is_service_account) {
              return true
            }
            if (formValue.password_strategy === 'custom') {
              return false
            } else if (formValue.update_password) {
              return false
            } else {
              return true
            }
          }
        },
        system_roles: {
          component: Select2,
          rules: [rules.Required],
          el: {
            multiple: true,
            ajax: {
              url: '/api/v1/rbac/system-roles/?id!=00000000-0000-0000-0000-000000000004',
              transformOption: (item) => {
                return {
                  label: item.display_name,
                  value: item.id
                }
              }
            }
          },
          hidden: () => {
            return !this.$hasPerm('rbac.add_systemrolebinding')
          },
          value: []
        },
        org_roles: {
          component: Select2,
          label: this.$t('OrgRoles'),
          rules: this.$store.getters.currentOrgIsRoot ? [] : [rules.RequiredChange],
          helpTextFormatter: () => {
            const handleClick = () => {
              this.$router.push({ name: 'RoleList' })
              // window.open('/settings/roles', '_blank')
            }
            return (
              <el-link onClick={handleClick}>
                <i class="fa fa-external-link" /> {roleManage}
              </el-link>
            )
          },
          el: {
            multiple: true,
            ajax: {
              url: '/api/v1/rbac/org-roles/',
              transformOption: (item) => {
                return {
                  label: item.display_name,
                  value: item.id
                }
              }
            },
            disabled: this.$store.getters.currentOrgIsRoot,
            value: []
          },
          hidden: () => {
            return (
              !this.$store.getters.hasValidLicense ||
              !this.$hasPerm('rbac.add_orgrolebinding') ||
              this.$store.getters.currentOrgIsRoot
            )
          }
        },
        groups: {
          type: 'resourceSelect',
          component: ResourceSelect,
          helpTextAsPlaceholder: true,
          el: {
            value: [],
            disabled: this.$store.getters.currentOrgIsRoot,
            url: '/api/v1/users/groups/?fields_size=mini&order=name',
            resourceName: this.$t('UserGroups')
          }
        },
        phone: {
          component: PhoneInput
        },
        is_active: {
          label: this.$t('IsActive'),
          el: {}
        },
        // Switches de expiracao, para conta nominal e de servico
        expire_account: {
          component: Switcher,
          label: this.$t('AccountExpires'),
          helpText: this.$t('AccountExpiresHelpText')
        },
        expire_password: {
          component: Switcher,
          label: this.$t('PasswordExpires'),
          helpText: this.$t('PasswordExpiresHelpText')
        },
        // Sem expiracao da conta, a data de expiracao nao se aplica
        date_expired: {
          hidden: (formValue) => !formValue.expire_account
        }
      },
      submitMethod: () => {
        if (this.$context.get('id')) {
          return 'put'
        } else {
          return 'post'
        }
      },
      afterGetFormValue(obj) {
        if (obj?.id) {
          obj.org_roles = obj.org_roles?.map(({ id }) => id)
          obj.system_roles = obj.system_roles?.map(({ id }) => id)
          obj.mfa_level.value = this.initial.mfa_level || obj.mfa_level.value
        }
        return obj
      },
      cleanFormValue(value) {
        const method = this.submitMethod()
        if (method === 'post' && value.password_strategy === 'email') {
          delete value['password']
          if (this.currentOrgIsRoot) {
            delete value['groups']
          }
        }
        if (value.update_password !== undefined) {
          delete value.update_password
        }
        if (value.source !== 'local') {
          delete value.need_update_password
        }
        delete value.mfa_reset
        delete value.service_account_tip
        if ([MFALevel.allUsers, MFALevel.onlyAdminUsers].indexOf(value.mfa_level) > -1) {
          delete value.mfa_level
        }
        if (value.is_service_account) {
          // Conta de servico: sem MFA e sem senha
          value.mfa_level = 0
          delete value.password
          delete value.need_update_password
        }
        return value
      }
    }
  },
  computed: {
    ...mapGetters(['currentOrgIsRoot', 'currentUser'])
  },
  async mounted() {
    if (this.currentOrgIsRoot) {
      this.fieldsMeta.groups.el.disabled = true
    }
    await this.setDefaultRoles()
    this.disableMFAFieldIfNeed(null)
    this.loading = false
  },
  methods: {
    afterGetUser(user) {
      this.user = user
      if (this.user.id === this.currentUser.id) {
        const fieldsToUpdate = ['system_roles', 'org_roles', 'is_active']
        fieldsToUpdate.forEach((field) => {
          const msg = this.$t('disallowSelfUpdateFields', {
            attr: this.fieldsMeta[field]['label']
          })
          this.fieldsMeta[field].el.disabled = true
          this.fieldsMeta[field].helpTip = msg
        })
      }
      this.fieldsMeta.password.el.userIsOrgAdmin = user['is_org_admin']
      this.updateMFAResetField(user)
      if (this.$context.get('clone_from')) {
        this.user.groups = []
      }
      this.disableMFAFieldIfNeed(user)
    },
    async setDefaultRoles() {
      const roles = await this.$axios.get('/api/v1/rbac/roles/')
      this.initial.system_roles = roles
        .filter((role) => role.name === 'User')
        .map((role) => role.id)
      this.initial.org_roles = roles
        .filter((role) => role.name === 'OrgUser')
        .map((role) => role.id)
    },
    updateMFAResetField(user) {
      // mfa_level is {value, label} from the API; 0 means MFA is not enabled for this user
      const mfaLevel = user?.mfa_level?.value ?? user?.mfa_level
      // MFA tambem vale quando a configuracao global o exige de todos os usuarios
      const forcedForAll =
        store.getters.publicSettings['SECURITY_MFA_AUTH'] === MFASystemSetting.allUsers
      const mfaEnabled = Number(mfaLevel) > 0 || forcedForAll
      this.fieldsMeta.mfa_reset.el = {
        userId: String(user?.id || this.$context.get('id') || ''),
        disabled: !this.$hasPerm('users.change_user') || !mfaEnabled,
        tip: mfaEnabled ? '' : this.$t('ResetMFANotEnabled')
      }
    },
    onSubmitSuccess(res) {
      // Access key e secret sao exibidos uma unica vez
      if (res?.service_access_key) {
        showServiceAccessKeyDialog(this, res.service_access_key)
      }
    },
    disableMFAFieldIfNeed(user) {
      let options = null
      let mfa_level = null
      // SECURITY_MFA_AUTH: 0 disabled, 1 enabled for all, 2 enabled for admins only
      const securityMFAAuth = store.getters.publicSettings['SECURITY_MFA_AUTH']
      const adminUserIsNeed =
        (user?.is_superuser || user?.is_org_admin) &&
        this.$context.get('action') === 'update' &&
        securityMFAAuth === MFASystemSetting.onlyAdminUsers
      if (securityMFAAuth === MFASystemSetting.allUsers) {
        options = [
          {
            value: MFALevel.allUsers,
            label: this.$t('MFAAllUsers')
          }
        ]
        mfa_level = MFALevel.allUsers
      }
      if (securityMFAAuth === MFASystemSetting.onlyAdminUsers && adminUserIsNeed) {
        options = [
          {
            value: MFALevel.onlyAdminUsers,
            label: this.$t('MFAOnlyAdminUsers')
          }
        ]
        mfa_level = MFALevel.onlyAdminUsers
      }
      if (mfa_level !== null && options !== null) {
        this.fieldsMeta['mfa_level'].options = options
        this.initial.mfa_level = mfa_level
      }
    }
  }
}
</script>

<style lang="scss" scoped></style>
