const find = selector => document.querySelector(selector)
const buttons = document.querySelectorAll('[data-action]')
const cancel = find('#cancel')
cancel.onclick = () => window.setup.request('cancel')
const statusLine = find('[role=status]')
const bar = find('progress')
window.setup.request('status').then(({hd,nearby}) => {
  find('[data-action=nearby]').hidden = !nearby
  if (!hd) return
  find('h1').textContent = 'HD movie pack'
  find('#details').textContent = 'Add 153 HD clips. You can still switch back to the original movies in Settings.'
  find('.primary').textContent = 'Download HD movies · 1.60 GB'
  find('#hint').textContent = 'Choose the HD v1 ZIP, the original Android full ZIP or a folder containing movie-hd. Allow 3.4 GB free during download and setup.'
})
window.setup.onProgress((label,pct) => {
  bar.value = pct
  statusLine.textContent = label + ' · ' + Math.round(pct*100) + '%'
})
for (const button of buttons) button.onclick = async () => {
  buttons.forEach(b => b.disabled = true)
  cancel.hidden = false
  bar.hidden = false
  bar.removeAttribute('value')
  statusLine.textContent = 'Preparing installation…'
  try {
    const result = await window.setup.request(button.dataset.action)
    statusLine.textContent = result?.error || ''
  } catch (e) { statusLine.textContent = e.message }
  bar.hidden = true
  cancel.hidden = true
  buttons.forEach(b => b.disabled = false)
}
