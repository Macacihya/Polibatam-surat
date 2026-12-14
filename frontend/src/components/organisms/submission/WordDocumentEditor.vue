<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { StarterKit } from '@tiptap/starter-kit'
import { Underline } from '@tiptap/extension-underline'
import { TextAlign } from '@tiptap/extension-text-align'
import { Table } from '@tiptap/extension-table'
import { TableRow } from '@tiptap/extension-table-row'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'
import { Placeholder } from '@tiptap/extension-placeholder'
import { resolveRepositoryUrl } from '@/utils/utils'

const props = defineProps({
  modelValue: {
    type: String,
    default: '',
  },
  readonly: {
    type: Boolean,
    default: false,
  },
  filepath: {
    type: String,
    default: '',
  },
  placeholder: {
    type: String,
    default: 'Mulai ketik naskah surat atau muat dari template...',
  },
})

const emit = defineEmits(['update:modelValue', 'download'])

const isFullscreen = ref(false)

const editor = useEditor({
  content: props.modelValue || '<p></p>',
  editable: !props.readonly,
  extensions: [
    StarterKit.configure({
      heading: {
        levels: [1, 2, 3, 4],
      },
    }),
    Underline,
    TextAlign.configure({
      types: ['heading', 'paragraph'],
    }),
    Table.configure({
      resizable: true,
      HTMLAttributes: {
        class: 'word-editor-table',
      },
    }),
    TableRow,
    TableHeader,
    TableCell,
    Placeholder.configure({
      placeholder: props.placeholder,
    }),
  ],
  onUpdate() {
    if (!editor.value) return
    emit('update:modelValue', editor.value.getHTML())
  },
})

// Sync external modelValue changes
watch(
  () => props.modelValue,
  newVal => {
    if (!editor.value) return
    const currentHtml = editor.value.getHTML()
    if (newVal !== currentHtml && (newVal || currentHtml !== '<p></p>')) {
      editor.value.commands.setContent(newVal || '<p></p>', false)
    }
  },
)

// Sync readonly state
watch(
  () => props.readonly,
  val => {
    if (editor.value) {
      editor.value.setEditable(!val)
    }
  },
)

const toggleFullscreen = () => {
  isFullscreen.value = !isFullscreen.value
}

const isPdfFile = computed(() => Boolean(props.filepath && props.filepath.toLowerCase().endsWith('.pdf')))

const handleDownload = () => {
  if (props.filepath) {
    window.open(resolveRepositoryUrl(props.filepath), '_blank')
  } else {
    emit('download')
  }
}

const insertTable = (rows = 3, cols = 3) => {
  if (!editor.value) return
  editor.value.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run()
}

onBeforeUnmount(() => {
  if (editor.value) {
    editor.value.destroy()
  }
})
</script>

<template>
  <div
    class="word-document-editor-wrapper"
    :class="{ 'is-fullscreen': isFullscreen }"
  >
    <!-- TOP TOOLBAR -->
    <div class="editor-toolbar-header d-flex align-center flex-wrap gap-2 px-4 py-2 border-b">
      <!-- Readonly Indicator -->
      <div
        v-if="readonly"
        class="d-flex align-center gap-2 text-subtitle-2 text-medium-emphasis me-auto"
      >
        <VIcon
          icon="tabler-eye"
          size="20"
          color="info"
        />
        <span>Mode Pratinjau Dokumen (Hanya Baca)</span>
      </div>

      <!-- Editing Controls (When not readonly) -->
      <template v-if="!readonly && editor">
        <!-- History: Undo / Redo -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VBtn
            icon="tabler-arrow-back-up"
            size="small"
            variant="text"
            density="compact"
            :disabled="!editor.can().undo()"
            title="Urungkan (Ctrl+Z)"
            @click="editor.chain().focus().undo().run()"
          />
          <VBtn
            icon="tabler-arrow-forward-up"
            size="small"
            variant="text"
            density="compact"
            :disabled="!editor.can().redo()"
            title="Ulangi (Ctrl+Y)"
            @click="editor.chain().focus().redo().run()"
          />
        </div>

        <!-- Typography / Headings -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VBtn
            size="small"
            variant="text"
            density="compact"
            class="px-2 text-none"
            :color="editor.isActive('paragraph') ? 'primary' : 'default'"
            @click="editor.chain().focus().setParagraph().run()"
          >
            Normal
          </VBtn>
          <VBtn
            size="small"
            variant="text"
            density="compact"
            class="px-2 text-none"
            :color="editor.isActive('heading', { level: 1 }) ? 'primary' : 'default'"
            @click="editor.chain().focus().toggleHeading({ level: 1 }).run()"
          >
            H1
          </VBtn>
          <VBtn
            size="small"
            variant="text"
            density="compact"
            class="px-2 text-none"
            :color="editor.isActive('heading', { level: 2 }) ? 'primary' : 'default'"
            @click="editor.chain().focus().toggleHeading({ level: 2 }).run()"
          >
            H2
          </VBtn>
          <VBtn
            size="small"
            variant="text"
            density="compact"
            class="px-2 text-none"
            :color="editor.isActive('heading', { level: 3 }) ? 'primary' : 'default'"
            @click="editor.chain().focus().toggleHeading({ level: 3 }).run()"
          >
            H3
          </VBtn>
        </div>

        <!-- Inline Formatting: Bold, Italic, Underline, Strike -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VBtn
            icon="tabler-bold"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('bold') ? 'primary' : 'default'"
            title="Tebal (Ctrl+B)"
            @click="editor.chain().focus().toggleBold().run()"
          />
          <VBtn
            icon="tabler-italic"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('italic') ? 'primary' : 'default'"
            title="Miring (Ctrl+I)"
            @click="editor.chain().focus().toggleItalic().run()"
          />
          <VBtn
            icon="tabler-underline"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('underline') ? 'primary' : 'default'"
            title="Garis Bawah (Ctrl+U)"
            @click="editor.chain().focus().toggleUnderline().run()"
          />
          <VBtn
            icon="tabler-strikethrough"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('strike') ? 'primary' : 'default'"
            title="Coret"
            @click="editor.chain().focus().toggleStrike().run()"
          />
        </div>

        <!-- Text Alignment -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VBtn
            icon="tabler-align-left"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive({ textAlign: 'left' }) ? 'primary' : 'default'"
            title="Rata Kiri"
            @click="editor.chain().focus().setTextAlign('left').run()"
          />
          <VBtn
            icon="tabler-align-center"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive({ textAlign: 'center' }) ? 'primary' : 'default'"
            title="Rata Tengah"
            @click="editor.chain().focus().setTextAlign('center').run()"
          />
          <VBtn
            icon="tabler-align-right"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive({ textAlign: 'right' }) ? 'primary' : 'default'"
            title="Rata Kanan"
            @click="editor.chain().focus().setTextAlign('right').run()"
          />
          <VBtn
            icon="tabler-align-justified"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive({ textAlign: 'justify' }) ? 'primary' : 'default'"
            title="Rata Kanan Kiri (Justify)"
            @click="editor.chain().focus().setTextAlign('justify').run()"
          />
        </div>

        <!-- Lists -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VBtn
            icon="tabler-list"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('bulletList') ? 'primary' : 'default'"
            title="Daftar Butir (Bullet)"
            @click="editor.chain().focus().toggleBulletList().run()"
          />
          <VBtn
            icon="tabler-list-numbers"
            size="small"
            variant="text"
            density="compact"
            :color="editor.isActive('orderedList') ? 'primary' : 'default'"
            title="Daftar Nomor"
            @click="editor.chain().focus().toggleOrderedList().run()"
          />
        </div>

        <!-- Tables Menu -->
        <div class="d-flex align-center gap-1 border-e pe-2">
          <VMenu>
            <template #activator="{ props: menuProps }">
              <VBtn
                v-bind="menuProps"
                size="small"
                variant="text"
                density="compact"
                class="px-2 text-none"
                :color="editor.isActive('table') ? 'primary' : 'default'"
              >
                <VIcon
                  icon="tabler-table"
                  size="18"
                  class="me-1"
                />
                <span>Tabel</span>
                <VIcon
                  icon="tabler-chevron-down"
                  size="16"
                  class="ms-1"
                />
              </VBtn>
            </template>
            <VList density="compact">
              <VListItem
                title="Sisipkan Tabel (3x3)"
                prepend-icon="tabler-table-plus"
                @click="insertTable(3, 3)"
              />
              <VListItem
                title="Sisipkan Tabel (4x2)"
                prepend-icon="tabler-table-plus"
                @click="insertTable(4, 2)"
              />
              <VDivider class="my-1" />
              <VListItem
                :disabled="!editor.isActive('table')"
                title="Tambah Baris di Bawah"
                prepend-icon="tabler-row-insert-bottom"
                @click="editor.chain().focus().addRowAfter().run()"
              />
              <VListItem
                :disabled="!editor.isActive('table')"
                title="Hapus Baris"
                prepend-icon="tabler-row-remove"
                @click="editor.chain().focus().deleteRow().run()"
              />
              <VListItem
                :disabled="!editor.isActive('table')"
                title="Tambah Kolom di Kanan"
                prepend-icon="tabler-column-insert-right"
                @click="editor.chain().focus().addColumnAfter().run()"
              />
              <VListItem
                :disabled="!editor.isActive('table')"
                title="Hapus Kolom"
                prepend-icon="tabler-column-remove"
                @click="editor.chain().focus().deleteColumn().run()"
              />
              <VDivider class="my-1" />
              <VListItem
                :disabled="!editor.isActive('table')"
                title="Hapus Tabel"
                prepend-icon="tabler-trash"
                class="text-error"
                @click="editor.chain().focus().deleteTable().run()"
              />
            </VList>
          </VMenu>
        </div>
      </template>

      <!-- Right Toolbar Actions: Download .docx & Fullscreen -->
      <div class="d-flex align-center gap-2 ms-auto">
        <VBtn
          v-if="filepath"
          size="small"
          variant="tonal"
          :color="isPdfFile ? 'success' : 'primary'"
          density="comfortable"
          class="text-none"
          :title="isPdfFile ? 'Unduh PDF Resmi' : 'Unduh berkas .docx asli'"
          @click="handleDownload"
        >
          <VIcon
            :icon="isPdfFile ? 'tabler-file-type-pdf' : 'tabler-download'"
            size="18"
            class="me-1"
          />
          <span>{{ isPdfFile ? 'Unduh PDF Resmi' : 'Unduh .docx' }}</span>
        </VBtn>

        <VBtn
          :icon="isFullscreen ? 'tabler-minimize' : 'tabler-maximize'"
          size="small"
          variant="text"
          density="compact"
          :title="isFullscreen ? 'Tutup Layar Penuh (Esc)' : 'Layar Penuh'"
          @click="toggleFullscreen"
        />
      </div>
    </div>

    <!-- WORKSPACE CANVAS (A4 SHEET) -->
    <div class="word-canvas-scroller">
      <div class="word-page-a4">
        <EditorContent
          :editor="editor"
          class="word-editor-content"
        />
      </div>
    </div>
  </div>
</template>

<style lang="scss">
.word-document-editor-wrapper {
  display: flex;
  flex-direction: column;
  background-color: #f1f4f9;
  border: 1px solid #dcdfe6;
  border-radius: 8px;
  overflow: hidden;
  transition: all 0.25s ease;

  &.is-fullscreen {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100vw;
    height: 100vh;
    z-index: 9999;
    border-radius: 0;
    border: none;
  }

  .editor-toolbar-header {
    background-color: #ffffff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
    z-index: 10;
  }

  .word-canvas-scroller {
    flex: 1;
    overflow-y: auto;
    padding: 32px 16px;
    background: #eef2f6;
    display: flex;
    justify-content: center;
  }

  .word-page-a4 {
    width: 100%;
    max-width: 820px;
    min-height: 960px;
    padding: 56px 64px;
    margin: 0 auto;
    background: #ffffff;
    border-radius: 2px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
    box-sizing: border-box;

    @media (max-width: 768px) {
      padding: 32px 24px;
      min-height: 600px;
    }
  }

  /* Document Typography matching Polibatam Word letters */
  .word-editor-content {
    font-family: 'Bookman Old Style', 'Times New Roman', Georgia, serif;
    font-size: 15px;
    line-height: 1.65;
    color: #1e293b;
    outline: none;

    .ProseMirror {
      outline: none;
      min-height: 850px;

      > * + * {
        margin-top: 0.75em;
      }

      p {
        margin: 0.5em 0;
      }

      h1, h2, h3, h4 {
        line-height: 1.3;
        margin-top: 1.2em;
        margin-bottom: 0.5em;
        font-weight: 700;
        color: #0f172a;
      }

      h1 { font-size: 1.55em; text-align: center; }
      h2 { font-size: 1.35em; }
      h3 { font-size: 1.15em; }

      ul, ol {
        padding-left: 28px;
        margin: 0.5em 0;
      }

      /* Polished Word-like tables */
      table.word-editor-table {
        width: 100%;
        border-collapse: collapse;
        margin: 1.2em 0;
        table-layout: fixed;

        td, th {
          min-width: 80px;
          border: 1px solid #cbd5e1;
          padding: 8px 12px;
          vertical-align: top;
          box-sizing: border-box;
          position: relative;

          > * {
            margin-bottom: 0;
          }
        }

        th {
          font-weight: bold;
          text-align: left;
          background-color: #f8fafc;
        }

        .selectedCell:after {
          z-index: 2;
          position: absolute;
          content: "";
          left: 0; right: 0; top: 0; bottom: 0;
          background: rgba(14, 165, 233, 0.15);
          pointer-events: none;
        }
      }
    }
  }
}
</style>
