// Signs out of FINE on this device: clears only the saved session, then goes to Log in.
export function logOut(navigate) {
  localStorage.removeItem('token')
  localStorage.removeItem('user')
  navigate('/login', { replace: true })
}
