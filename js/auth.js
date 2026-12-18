
/*
 * Ledgerly Authentication
 * Controls sign-in, registration and sign-out.
 *
 * The authentication screen remains visible while the
 * workspace and dashboard are being initialized.
 * It disappears only after dashboard activation succeeds.
 */

document.addEventListener("DOMContentLoaded", async function () {
    "use strict";

    const supabase = window.ledgerlySupabase;

    const authScreen = document.getElementById("auth-screen");
    const authStatus = document.getElementById("auth-status");

    const signInForm = document.getElementById("auth-signin-form");
    const signUpForm = document.getElementById("auth-signup-form");

    const loginView = document.getElementById("auth-login-view");
    const signupView = document.getElementById("auth-signup-view");

    const showSignupButton = document.getElementById("auth-show-signup");
    const showSigninButton = document.getElementById("auth-show-signin");

    const authCard = document.querySelector(".auth-card");
    const appShell = document.querySelector(".app-shell");

    let authenticationAnnounced = false;

    function showStatus(message) {
        if (authStatus) {
            authStatus.textContent = message;
        }
    }

    function showAuthenticationScreen() {
        if (!authScreen) return;

        authScreen.hidden = false;
        authScreen.style.display = "";
        authScreen.style.position = "";
        authScreen.style.inset = "";
        authScreen.style.zIndex = "";
    }

    function hideAuthenticationScreen() {
        if (!authScreen) return;

        authScreen.hidden = true;
        authScreen.style.display = "";
        authScreen.style.position = "";
        authScreen.style.inset = "";
        authScreen.style.zIndex = "";
    }

    function keepDashboardHidden() {
        if (appShell) {
            appShell.hidden = true;
            appShell.style.display = "none";
        }
    }

    // Start in the signed-out presentation until the session is checked.
    keepDashboardHidden();
    showAuthenticationScreen();

    if (!supabase) {
        showStatus(
            "Supabase connection unavailable. Check your configuration."
        );
        return;
    }

    if (
        !signInForm ||
        !signUpForm ||
        !loginView ||
        !signupView ||
        !authCard
    ) {
        showStatus("The Ledgerly authentication form could not be found.");
        return;
    }

    // Switch between sign-in and registration views.
    function showLoginView() {
        loginView.hidden = false;
        signupView.hidden = true;
        authCard.classList.remove("authenticated");
        showStatus("");
        showAuthenticationScreen();
    }

    function showSignupView() {
        loginView.hidden = true;
        signupView.hidden = false;
        authCard.classList.remove("authenticated");
        showStatus("");
        showAuthenticationScreen();
    }

    if (showSignupButton) {
        showSignupButton.addEventListener("click", showSignupView);
    }

    if (showSigninButton) {
        showSigninButton.addEventListener("click", showLoginView);
    }

    // Password visibility toggles.
    document.querySelectorAll(".password-toggle").forEach(function (button) {
        button.addEventListener("click", function () {
            const targetId = button.dataset.target;
            const passwordInput = document.getElementById(targetId);

            if (!passwordInput) return;

            const showingPassword = passwordInput.type === "text";

            passwordInput.type = showingPassword ? "password" : "text";

            button.setAttribute("aria-pressed", String(!showingPassword));
            button.setAttribute(
                "aria-label",
                showingPassword ? "Show password" : "Hide password"
            );
            button.title = showingPassword ? "Show password" : "Hide password";

            // Change the eye icon to match the current state.
            button.innerHTML = showingPassword
                ? `<svg viewBox="0 0 24 24" aria-hidden="true">
                       <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/>
                       <circle cx="12" cy="12" r="3"/>
                   </svg>`
                : `<svg viewBox="0 0 24 24" aria-hidden="true">
                       <path d="M3 3l18 18"/>
                       <path d="M10.6 6.2A10.9 10.9 0 0 1 12 6c6.5 0 10 6 10 6a16.5 16.5 0 0 1-3.1 3.8"/>
                       <path d="M6.2 6.2C3.5 8 2 12 2 12s3.5 6 10 6c1.1 0 2.1-.2 3-.5"/>
                   </svg>`;
        });
    });

    // Create the sign-out button.
    const signOutButton = document.createElement("button");
    signOutButton.type = "button";
    signOutButton.textContent = "Sign out";
    signOutButton.hidden = true;

    authCard.appendChild(signOutButton);

    function showAuthenticatedUser(email) {
        authCard.classList.add("authenticated");

        showStatus(
            "Authentication successful: " + email +
            ". Preparing your secure Ledgerly workspace..."
        );

        loginView.hidden = true;
        signupView.hidden = true;
        signOutButton.hidden = false;

        showAuthenticationScreen();

        // Announce authentication only once until sign-out.
        if (!authenticationAnnounced) {
            authenticationAnnounced = true;

            window.dispatchEvent(
                new CustomEvent("ledgerly:authenticated")
            );
        }
    }

    function showAuthenticationForms() {
        authCard.classList.remove("authenticated");

        signOutButton.hidden = true;

        // Always return to the clean sign-in screen.
        showLoginView();
    }

    // Hide the authentication panel only after bootstrap confirms
    // that the dashboard has been activated successfully.
    window.addEventListener("ledgerly:dashboard-ready", function () {
        hideAuthenticationScreen();
    });

    // Restore an existing Supabase session.
    try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;

        if (data.session && data.session.user) {
            showAuthenticatedUser(data.session.user.email);
        } else {
            showAuthenticationForms();
        }

    } catch (error) {
        showAuthenticationForms();
        showStatus("Unable to check your session: " + error.message);
    }

    // Sign in.
    signInForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        showStatus("Signing in...");

        const email = document.getElementById("auth-login-email").value;
        const password = document.getElementById("auth-login-password").value;

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) {
            showStatus("Sign-in failed: " + error.message);
            return;
        }

        if (data.user) {
            showAuthenticatedUser(data.user.email);
        }
    });

    // Register a new account.
    signUpForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        showStatus("Creating your account...");

        const email = document.getElementById("auth-signup-email").value;
        const password = document.getElementById("auth-signup-password").value;

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                emailRedirectTo: window.location.origin + "/index.html"
            }
        });

        if (error) {
            showStatus("Registration failed: " + error.message);
            return;
        }

        if (data.session && data.user) {
            showAuthenticatedUser(data.user.email);
        } else {
            showStatus(
                "Account created. Please check your email to confirm registration."
            );
        }
    });

    // Sign out.
    signOutButton.addEventListener("click", async function () {
        showStatus("Signing out...");

        const { error } = await supabase.auth.signOut();

        if (error) {
            showStatus("Sign-out failed: " + error.message);
            return;
        }

        authenticationAnnounced = false;

        if (window.LedgerlyWorkspace) {
            window.LedgerlyWorkspace.clear();
        }

        if (window.LedgerlyDataStore) {
            window.LedgerlyDataStore.clearWorkspaceContext();
        }

        keepDashboardHidden();

        signInForm.reset();
        signUpForm.reset();

        // Return both password fields to hidden mode.
        document.querySelectorAll(".password-toggle").forEach(function (button) {
            const passwordInput = document.getElementById(button.dataset.target);

            if (passwordInput) {
                passwordInput.type = "password";
            }

            button.setAttribute("aria-pressed", "false");
            button.setAttribute("aria-label", "Show password");
            button.title = "Show password";
        });

        showAuthenticationForms();
        showStatus("You have signed out successfully.");

        window.dispatchEvent(
            new CustomEvent("ledgerly:signed-out")
        );
    });
});
