import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";

const customClass = {
  popup: "leafguard-swal",
  title: "leafguard-swal__title",
  htmlContainer: "leafguard-swal__text",
  actions: "leafguard-swal__actions",
  confirmButton: "leafguard-swal__confirm",
  cancelButton: "leafguard-swal__cancel",
};

export function confirmAction({
  title,
  text,
  confirmButtonText = "Continue",
  cancelButtonText = "Cancel",
}) {
  return Swal.fire({
    title,
    text,
    icon: "warning",
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    reverseButtons: true,
    buttonsStyling: false,
    customClass,
  });
}

export function showErrorAlert(title, text) {
  return Swal.fire({
    title,
    text,
    icon: "error",
    buttonsStyling: false,
    customClass,
  });
}

export function showSuccessToast(title) {
  return Swal.fire({
    toast: true,
    position: "top-end",
    icon: "success",
    title,
    showConfirmButton: false,
    timer: 1800,
    timerProgressBar: true,
    customClass: { popup: "leafguard-swal leafguard-swal--toast" },
  });
}
