// Complex Dynamics Research Lab. All recurrence, derivative, cycle search,
// parameter center search and real bifurcation arithmetic is native PlusMinus.
// Host supplies bounded cdr_* settings; standalone default is a critical orbit.
if (cdr_mode < 1) {
    cdr_mode = 1;
    cdr_cr = -0.75;
    cdr_ci = 0.1;
    cdr_zr = 0;
    cdr_zi = 0;
    cdr_limit = 128;
    cdr_period = 2;
}

// 1: orbit: n, Re, Im, modulus, arg, step length, log sensitivity to c,
// finite-time mean log |2z_k| (k=1..n), lag-p residual, escaped.
// -1000000 denotes unavailable/zero logarithm; -1 unavailable lag.
if (cdr_mode < 2) {
    cdr_orbit[10 * (cdr_limit + 1)];
    cdo_r = cdr_zr;
    cdo_i = cdr_zi;
    cdo_dr = 0;
    cdo_di = 0;
    cdo_ls = 0;
    cdo_inv = 1;
    cdo_sum = 0;
    cdo_zero = 0;
    cdo_n = 0;
    cdo_step = 0;
    cdo_radius = max(2, hypot(cdr_cr, cdr_ci));
    if (hypot(cdr_zr, cdr_zi) < 0.000000000000000000000000000001) {
        // Only the exact critical orbit uses radius 2.
        if (cdr_zr) {} else { if (cdr_zi) {} else { cdo_radius = 2; } }
    }
    cdo_done = 0;
    while (cdo_n < cdr_limit + 1 && cdo_done < 1) {
        cdo_m = hypot(cdo_r,cdo_i);
        cdo_arg = 0;
        if (cdo_m > 0) { cdo_arg = atan2(cdo_i,cdo_r); }
        cdo_sensitivity = -1000000;
        cdo_dm = hypot(cdo_dr,cdo_di);
        if (cdo_dm > 0) { cdo_sensitivity = log(cdo_dm) + cdo_ls; }
        cdo_lyap = -1000000;
        if (cdo_n > 0) {
            if (cdo_m > 0) { cdo_sum = cdo_sum + log(2*cdo_m); }
            else { cdo_zero = 1; }
            if (cdo_zero < 1) { cdo_lyap = cdo_sum/cdo_n; }
        }
        cdo_lag = -1;
        if (cdo_n > cdr_period - 1) {
            cdo_prev = 10*(cdo_n-cdr_period);
            cdo_lag = hypot(cdo_r-cdr_orbit[cdo_prev+1],cdo_i-cdr_orbit[cdo_prev+2]);
        }
        cdo_done = cdo_r*cdo_r+cdo_i*cdo_i > cdo_radius*cdo_radius;
        cdo_off = 10*cdo_n;
        cdr_orbit[cdo_off] = cdo_n;
        cdr_orbit[cdo_off+1] = cdo_r;
        cdr_orbit[cdo_off+2] = cdo_i;
        cdr_orbit[cdo_off+3] = cdo_m;
        cdr_orbit[cdo_off+4] = cdo_arg;
        cdr_orbit[cdo_off+5] = cdo_step;
        cdr_orbit[cdo_off+6] = cdo_sensitivity;
        cdr_orbit[cdo_off+7] = cdo_lyap;
        cdr_orbit[cdo_off+8] = cdo_lag;
        cdr_orbit[cdo_off+9] = cdo_done;
        if (cdo_done < 1 && cdo_n < cdr_limit) {
            // Derivative with respect to c at fixed z0. Mantissa + log scale.
            cdo_ndr = 2*(cdo_r*cdo_dr-cdo_i*cdo_di)+cdo_inv;
            cdo_di = 2*(cdo_r*cdo_di+cdo_i*cdo_dr);
            cdo_dr = cdo_ndr;
            if (max(abs(cdo_dr),abs(cdo_di)) > 10000000000) {
                cdo_dr = cdo_dr*0.0000000001;
                cdo_di = cdo_di*0.0000000001;
                cdo_ls = cdo_ls+log(10000000000);
                cdo_inv = cdo_inv*0.0000000001;
            }
            if (cdo_ls > 1 && max(abs(cdo_dr),abs(cdo_di)) < 0.0000000001) {
                cdo_dr = cdo_dr*10000000000;
                cdo_di = cdo_di*10000000000;
                cdo_ls = cdo_ls-log(10000000000);
                cdo_inv = exp(0-cdo_ls);
            }
            cdo_nr = cdo_r*cdo_r-cdo_i*cdo_i+cdr_cr;
            cdo_ni = 2*cdo_r*cdo_i+cdr_ci;
            cdo_step = hypot(cdo_nr-cdo_r,cdo_ni-cdo_i);
            cdo_r = cdo_nr;
            cdo_i = cdo_ni;
        }
        cdo_n = cdo_n+1;
    }
    resize(cdr_orbit,10*cdo_n);
    emit_series(10,cdr_orbit);
}

// 2: filled Julia set (fixed c, varied z0). 0 unresolved; n+1 is first
// escape at n, so initially exterior samples have value 1, not ambiguous 0.
func cd_julia(cdj_r,cdj_i,cdj_cr,cdj_ci,cdj_limit,cdj_radius2) {
    cdj_r2 = cdj_r*cdj_r;
    cdj_i2 = cdj_i*cdj_i;
    cdj_n = 0;
    while (cdj_n < cdj_limit+1) {
        if (cdj_r2+cdj_i2 > cdj_radius2) { return cdj_n+1; }
        if (cdj_n < cdj_limit) {
            cdj_next = cdj_r2-cdj_i2+cdj_cr;
            cdj_i = 2*cdj_r*cdj_i+cdj_ci;
            cdj_r = cdj_next;
            cdj_r2 = cdj_r*cdj_r;
            cdj_i2 = cdj_i*cdj_i;
        }
        cdj_n = cdj_n+1;
    }
    return 0;
}
if (cdr_mode > 1 && cdr_mode < 3) {
    cdr_julia[cdr_tw*cdr_th];
    cdj_radius = max(2,hypot(cdr_cr,cdr_ci));
    cdj_y = 0;
    while (cdj_y < cdr_th) {
        cdj_zi = cdr_center_im-(cdr_y+cdj_y+0.5-cdr_height/2)*cdr_scale;
        cdj_x = 0;
        while (cdj_x < cdr_tw) {
            cdj_zr = cdr_center_re+(cdr_x+cdj_x+0.5-cdr_width/2)*cdr_scale;
            cdr_julia[cdj_y*cdr_tw+cdj_x] = cd_julia(cdj_zr,cdj_zi,cdr_cr,cdr_ci,cdr_limit,cdj_radius*cdj_radius);
            cdj_x = cdj_x+1;
        }
        cdj_y = cdj_y+1;
    }
    emit_frame(cdr_tw,cdr_th,cdr_julia);
}

// 3: real quadratic family x -> x²+c. After burn-in, retain tail samples
// and running mean log|2x| over retained points. 0 valid flag = escaped.
// Rows: c, x, valid, finite-time log derivative average.
if (cdr_mode > 2 && cdr_mode < 4) {
    cdr_bif[4*cdr_count*cdr_keep];
    cdb_col = 0;
    while (cdb_col < cdr_count) {
        cdb_c = cdr_min+(cdr_first+cdb_col)*(cdr_max-cdr_min)/(cdr_columns-1);
        cdb_z = 0;
        cdb_n = 0;
        cdb_valid = 1;
        cdb_sum = 0;
        cdb_zero = 0;
        while (cdb_n < cdr_burn+cdr_keep) {
            if (cdb_valid) {
                cdb_z = cdb_z*cdb_z+cdb_c;
                if (abs(cdb_z) > 2) { cdb_valid = 0; cdb_z = 0; }
            }
            if (cdb_n > cdr_burn-1) {
                cdb_k = cdb_n-cdr_burn;
                cdb_o = 4*(cdb_col*cdr_keep+cdb_k);
                cdb_l = -1000000;
                if (cdb_valid) {
                    if (cdb_z) { cdb_sum = cdb_sum+log(abs(2*cdb_z)); }
                    else { cdb_zero = 1; }
                    if (cdb_zero < 1) { cdb_l = cdb_sum/(cdb_k+1); }
                }
                cdr_bif[cdb_o] = cdb_c;
                cdr_bif[cdb_o+1] = cdb_z;
                cdr_bif[cdb_o+2] = cdb_valid;
                cdr_bif[cdb_o+3] = cdb_l;
            }
            cdb_n = cdb_n+1;
        }
        cdb_col = cdb_col+1;
    }
    emit_series(4,cdr_bif);
}

// 4: solve f_c^p(z)-z=0 at fixed c; 5: solve f_c^p(0)=0 for c.
// Bounded damped Newton, real complex arithmetic. Evaluate residual and
// derivative, and retain the earliest return with a small residual as a
// candidate lower period (not a proof of primitive period).
func cd_eval(cde_mode,cde_x,cde_y,cde_cr,cde_ci,cde_p,cde_out) {
    cde_r = cde_x;
    cde_i = cde_y;
    cde_dr = 1;
    cde_di = 0;
    cde_base_r = cde_x;
    cde_base_i = cde_y;
    cde_add = 0;
    if (cde_mode > 4) {
        cde_cr = cde_x;
        cde_ci = cde_y;
        cde_r = 0;
        cde_i = 0;
        cde_dr = 0;
        cde_base_r = 0;
        cde_base_i = 0;
        cde_add = 1;
    }
    cde_n = 0;
    cde_valid = 1;
    cde_lower = 0;
    while (cde_n < cde_p && cde_valid) {
        cde_ndr = 2*(cde_r*cde_dr-cde_i*cde_di)+cde_add;
        cde_di = 2*(cde_r*cde_di+cde_i*cde_dr);
        cde_dr = cde_ndr;
        cde_nr = cde_r*cde_r-cde_i*cde_i+cde_cr;
        cde_i = 2*cde_r*cde_i+cde_ci;
        cde_r = cde_nr;
        cde_n = cde_n+1;
        if (hypot(cde_r,cde_i) > 8) { cde_valid = 0; }
        if (cde_lower < 1) {
            if (cde_p % cde_n) {} else {
                if (hypot(cde_r-cde_base_r,cde_i-cde_base_i) < 0.00000001) { cde_lower = cde_n; }
            }
        }
    }
    cde_out[0] = cde_valid;
    cde_out[1] = cde_r-cde_base_r;
    cde_out[2] = cde_i-cde_base_i;
    cde_out[3] = cde_dr;
    cde_out[4] = cde_di;
    if (cde_mode < 5) { cde_out[3] = cde_dr-1; }
    cde_out[5] = cde_lower;
    cde_out[6] = cde_dr; // preserve multiplier without subtract/add cancellation
    return 0;
}
if (cdr_mode > 3) {
    cdn_eval[7];
    cdn_try[7];
    cdn_x = cdr_seed_re;
    cdn_y = cdr_seed_im;
    cdn_n = 0;
    // Status: 0 exhausted, 1 converged, 2 singular derivative,
    // 3 invalid orbit/seed, 4 stalled line search.
    cdn_status = 0;
    cdn_dummy = cd_eval(cdr_mode,cdn_x,cdn_y,cdr_cr,cdr_ci,cdr_period,cdn_eval);
    while (cdn_n < cdr_newton && cdn_status < 1) {
        cdn_error = hypot(cdn_eval[1],cdn_eval[2]);
        cdn_den = cdn_eval[3]*cdn_eval[3]+cdn_eval[4]*cdn_eval[4];
        if (cdn_eval[0] < 1) { cdn_status = 3; }
        else {
            if (cdn_error < 0.000000000001) { cdn_status = 1; }
            else {
                if (cdn_den < 0.000000000000000000000001) { cdn_status = 2; }
                else {
                    cdn_dx = (cdn_eval[1]*cdn_eval[3]+cdn_eval[2]*cdn_eval[4])/cdn_den;
                    cdn_dy = (cdn_eval[2]*cdn_eval[3]-cdn_eval[1]*cdn_eval[4])/cdn_den;
                    cdn_alpha = 1;
                    cdn_attempt = 0;
                    cdn_accept = 0;
                    while (cdn_attempt < 12 && cdn_accept < 1) {
                        cdn_tx = cdn_x-cdn_alpha*cdn_dx;
                        cdn_ty = cdn_y-cdn_alpha*cdn_dy;
                        if (hypot(cdn_tx,cdn_ty) < 8) {
                            cdn_dummy = cd_eval(cdr_mode,cdn_tx,cdn_ty,cdr_cr,cdr_ci,cdr_period,cdn_try);
                            if (cdn_try[0] && hypot(cdn_try[1],cdn_try[2]) < cdn_error) {
                                cdn_accept = 1;
                                cdn_x = cdn_tx;
                                cdn_y = cdn_ty;
                                cdn_k = 0;
                                while (cdn_k < 7) { cdn_eval[cdn_k] = cdn_try[cdn_k]; cdn_k = cdn_k+1; }
                            }
                        }
                        cdn_alpha = cdn_alpha/2;
                        cdn_attempt = cdn_attempt+1;
                    }
                    if (cdn_accept) { cdn_n = cdn_n+1; } else { cdn_status = 4; }
                }
            }
        }
    }
    cdn_error = hypot(cdn_eval[1],cdn_eval[2]);
    if (cdn_eval[0] && cdn_error < 0.000000000001) { cdn_status = 1; }
    cdn_mr = 0;
    cdn_mi = 0;
    cdn_mm = 0;
    cdn_period = 0;
    cdn_stability = 0;
    if (cdn_status > 0 && cdn_status < 2) {
        cdn_period = cdn_eval[5];
        if (cdr_mode < 5) {
            // Re-evaluate the shortest candidate divisor to obtain its own
            // multiplier, rather than the multiplier of a repeated cycle.
            cdn_p = cdr_period;
            if (cdn_period > 0) { cdn_p = cdn_period; }
            cdn_dummy = cd_eval(cdr_mode,cdn_x,cdn_y,cdr_cr,cdr_ci,cdn_p,cdn_try);
            cdn_mr = cdn_try[6];
            cdn_mi = cdn_try[4];
            cdn_mm = hypot(cdn_mr,cdn_mi);
        }
        // 1 superattracting (machine zero), 2 attracting, 3 near neutral,
        // 4 repelling. The neutral tolerance is an explicit numerical band.
        cdn_stability = 3;
        if (cdn_mm < 0.99999999) { cdn_stability = 2; }
        if (cdn_mm > 1.00000001) { cdn_stability = 4; }
        if (cdn_mm) {} else { cdn_stability = 1; }
    }
    // status, root re/im, residual, derivative re/im, multiplier re/im/mod,
    // candidate period, accepted Newton steps, stability.
    cdr_result = [cdn_status,cdn_x,cdn_y,cdn_error,cdn_eval[3],cdn_eval[4],cdn_mr,cdn_mi,cdn_mm,cdn_period,cdn_n,cdn_stability];
    emit_series(12,cdr_result);
}
