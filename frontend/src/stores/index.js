import { Store } from 'vuex'

import app from './modules/app'
import backup from './modules/backup'

import dashboard from './modules/dashboard'
import document from './modules/document'
import documentType from './modules/document-type'
import submission from './modules/submission'
import verification from './modules/verification'

import regulation from './modules/regulation'

import group from './modules/group'
import unit from './modules/unit'
import user from './modules/user'
import notification from './modules/notification'
import numbering from './modules/numbering'
import template from './modules/template'

const store = new Store({
  modules: {
    app,
    backup,

    dashboard,
    document,
    documentType,
    submission,
    verification,

    regulation,

    group,
    unit,
    user,
    notification,
    numbering,
    template,
  },
})

export default store
