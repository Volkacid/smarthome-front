// Toast Notification System
class ToastNotificationSystem {
    constructor() {
        this.toasts = [];
        this.container = null;
        this.maxVisibleToasts = 5;
        this.toastDuration = 8000; // 8 seconds default (increased from 5)
        this.initialized = false;
    }

    createContainer() {
        // Check if body exists
        if (!document.body) {
            console.warn('Toast system: document.body not ready');
            return;
        }
        
        // Don't create if already exists
        let container = document.getElementById('toast-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'toast-container';
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        this.container = container;
        this.initialized = true;
    }

    show(message, type = 'info', duration = this.toastDuration) {
        // Initialize container if not already done
        if (!this.initialized) {
            this.createContainer();
        }
        
        // Check if container exists
        if (!this.container) {
            console.warn('Toast system: container not available');
            return;
        }
        
        const toastId = `${Date.now()}-${Math.random()}`;
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        toast.id = `toast-${toastId}`;
        toast.dataset.toastId = toastId;
        
        // Create toast content
        const icon = this.getIcon(type);
        
        toast.innerHTML = `
            <div class="toast-content">
                ${icon}
                <div class="toast-message">${message}</div>
            </div>
            <button class="toast-close">
                <i class="fas fa-times"></i>
            </button>
        `;
        
        // Add event listener for close button
        const closeBtn = toast.querySelector('.toast-close');
        closeBtn.addEventListener('click', () => {
            this.dismissToast(toastId);
        });
        
        this.container.appendChild(toast);
        
        // Trigger animation
        setTimeout(() => {
            toast.classList.add('show');
        }, 10);
        
        // Auto dismiss if duration is set
        if (duration > 0) {
            setTimeout(() => {
                this.dismissToast(toastId);
            }, duration);
        }
        
        // Handle overflow
        this.handleOverflow();
        
        this.toasts.push({ id: toastId, element: toast });
        return toast;
    }

    dismissToast(toastId) {
        const toast = document.getElementById(`toast-${toastId}`);
        if (toast) {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.remove();
                this.toasts = this.toasts.filter(t => t.id !== toastId);
            }, 300);
        }
    }

    handleOverflow() {
        const visibleToasts = Array.from(this.container.children);
        
        if (visibleToasts.length > this.maxVisibleToasts) {
            // Minimize older toasts (keep last 5 visible)
            visibleToasts.slice(0, visibleToasts.length - this.maxVisibleToasts).forEach(toast => {
                toast.classList.add('minimized');
                
                // Add click listener to expand minimized toast
                if (!toast.hasAttribute('data-expand-listener')) {
                    toast.setAttribute('data-expand-listener', 'true');
                    toast.style.cursor = 'pointer';
                    toast.addEventListener('click', () => {
                        toast.classList.remove('minimized');
                        toast.style.cursor = 'default';
                    });
                }
            });
        }
    }

    getIcon(type) {
        const icons = {
            'success': '<i class="fas fa-check-circle toast-icon"></i>',
            'error': '<i class="fas fa-exclamation-circle toast-icon"></i>',
            'warning': '<i class="fas fa-exclamation-triangle toast-icon"></i>',
            'info': '<i class="fas fa-info-circle toast-icon"></i>',
            'loading': '<i class="fas fa-spinner fa-spin toast-icon"></i>'
        };
        return icons[type] || icons.info;
    }

    // Convenience methods
    success(message, duration) {
        return this.show(message, 'success', duration);
    }

    error(message, duration) {
        return this.show(message, 'error', duration);
    }

    warning(message, duration) {
        return this.show(message, 'warning', duration);
    }

    info(message, duration) {
        return this.show(message, 'info', duration);
    }

    loading(message, duration = 0) {
        return this.show(message, 'loading', duration);
    }

    // Dismiss loading toast
    dismissLoading() {
        const loadingToasts = Array.from(this.container.children).filter(t => t.classList.contains('toast-loading'));
        loadingToasts.forEach(toast => {
            const toastId = toast.dataset.toastId;
            if (toastId) {
                this.dismissToast(toastId);
            }
        });
    }
}

// Initialize toast system when DOM is ready
function initializeToastSystem() {
    if (!window.toastSystem) {
        window.toastSystem = new ToastNotificationSystem();
        // Create container immediately if body is ready
        if (document.body) {
            window.toastSystem.createContainer();
        }
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeToastSystem);
} else {
    initializeToastSystem();
}

