(() => {
  // Desactivar el control experimental que simulaba ciclos de estado.
  // Se retirará cuando el check quede integrado en la función real de persistencia.
  document.querySelectorAll('.complete-check').forEach(button => button.remove());
})();