import Swal from 'sweetalert2';

const baseCustomClass = {
  popup: 'rounded-2xl border border-slate-200 shadow-2xl font-sans',
  title: 'text-lg font-semibold text-slate-900',
  htmlContainer: 'text-sm text-slate-600',
  actions: 'gap-2.5 mt-5',
  cancelButton: 'px-4 py-2 rounded-lg text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors focus:outline-none'
};

const Toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  timer: 3500,
  timerProgressBar: true,
  customClass: {
    popup: 'rounded-xl border border-slate-200 shadow-lg font-sans text-sm',
    title: 'text-sm font-medium text-slate-800'
  },
  didOpen: (toast) => {
    toast.onmouseenter = Swal.stopTimer;
    toast.onmouseleave = Swal.resumeTimer;
  }
});

export function showToast(icon, title) {
  return Toast.fire({
    icon,
    title
  });
}

export async function confirmAction({
  title,
  text,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false
}) {
  const result = await Swal.fire({
    icon: danger ? 'warning' : 'question',
    title,
    text,
    showCancelButton: true,
    confirmButtonText: confirmText,
    cancelButtonText: cancelText,
    reverseButtons: true,
    buttonsStyling: false,
    iconColor: danger ? '#dc2626' : '#4f46e5',
    customClass: {
      ...baseCustomClass,
      confirmButton: danger
        ? 'px-4 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm focus:outline-none'
        : 'px-4 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm focus:outline-none'
    }
  });

  return result.isConfirmed;
}

export function showAlert({ icon = 'info', title, text }) {
  return Swal.fire({
    icon,
    title,
    text,
    buttonsStyling: false,
    iconColor: icon === 'error' ? '#dc2626' : icon === 'success' ? '#10b981' : '#4f46e5',
    customClass: {
      ...baseCustomClass,
      confirmButton: 'px-4 py-2 rounded-lg text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm focus:outline-none'
    }
  });
}
