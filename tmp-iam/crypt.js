//RSA加密
function encryptByRSA(message) {
    //debugger;
    var encrypt = new JSEncrypt();
    //encrypt.setPublicKey('MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDAe/MJnyPCwEoIQtecuF85BLGu7EGw+Qp7CT3djdPfPUStAML+2hc2qywjEPLrozkQVGJ/2M7UQbMeQKeP/siFX2V91yqzklN2LHqOYFUUjHQxwsicQ9wEDKBLA6mXc4lUt/6ADhX4PDf2G71sN8Ab0fquTN/eOoL/J+AexMMHqQIDAQAB');
    encrypt.setPublicKey('MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC9t16RqQWUE/J1IyOfoNHc4r/h6RPnXcWTJ4IbhQVUsEqMMm65F0hiytAgozXmVw68yPJywbpblDrx9zl1wdRcdHCoUvmPdr9/oCQtpQyVc7BXZIN6wJlD6MTeMeni+N0toNPxfXjiAawjNHGZZuT8wQpNEMwsVyJ/lonXaVdGZwIDAQAB');
    var encrypted = encrypt.encrypt(message);
    /* encrypted = encrypted.replace(/\+/g, "+");
     encrypted = encrypted.replace(/\&/g, "&"); */
    return encrypted;
}