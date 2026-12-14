const find = selector => document.querySelector(selector)
const buttons = document.querySelectorAll('[data-action]')
const cancel = find('#cancel')
cancel.onclick = () => window.setup.request('cancel')
const statusLine = find('[role=status]')
const bar = find('progress')
window.setup.request('status').then(({hd,nearby,moving,directory}) => {
  find('#location').textContent = 'Game data · '+directory
  if (moving==='convert' || moving==='cleanup') {
    const clean=moving==='cleanup'
    find('h1').textContent=clean?'Finish cleanup':'Convert installed assets'
    find('#details').textContent=clean?'Verify the pack and remove remaining matching loose files.':'Your original files stay in place until you choose to convert them. Conversion needs 4 GB free and removes verified originals automatically. Older versions require loose files.'
    find('#hint').textContent='Your saves, settings and HD movies stay in place.'
    buttons.forEach(b=>b.hidden = ![moving,'back'].includes(b.dataset.action))
    return
  }
  if (moving) {
    find('h1').textContent = 'Move Game Data'
    find('#details').textContent = 'Choose the parent folder for ReZERO LIM Data. Allow room for a second copy of your installed packs during verification.'
    find('#hint').textContent = 'The new location will also be used for future downloads. Your saves and settings stay where they are.'
    buttons.forEach(b=>b.hidden = !['move','back'].includes(b.dataset.action))
    find('[data-action=browser]').hidden = hd
    find('[data-action=move]').classList.add('primary')
    find('[data-action=download]').classList.remove('primary')
    return
  }
  find('[data-action=nearby]').hidden = !nearby
  if (!hd) return
  find('h1').textContent = 'HD movie pack'
  find('#details').textContent = 'Add 153 HD clips. You can still switch back to the original movies in Settings.'
  find('.primary').textContent = 'Download HD movies · 1.60 GB'
  find('#hint').textContent = 'Choose the HD v1 ZIP, the original Android full ZIP or a folder containing movie-hd. Allow 3.4 GB free during download and setup.'
})
window.setup.onProgress((label,pct) => {
  if (label==='Removing verified originals') cancel.hidden = true
  bar.value = pct
  statusLine.textContent = label + ' · ' + Math.round(pct*100) + '%'
})
for (const button of buttons) button.onclick = async () => {
  buttons.forEach(b => b.disabled = true)
  cancel.hidden = false
  bar.hidden = false
  bar.removeAttribute('value')
  statusLine.textContent = button.dataset.action==='move' ? 'Preparing move…' : 'Preparing installation…'
  try {
    const result = await window.setup.request(button.dataset.action)
    statusLine.textContent = result?.error || ''
  } catch (e) { statusLine.textContent = e.message }
  bar.hidden = true
  cancel.hidden = true
  buttons.forEach(b => b.disabled = false)
}
