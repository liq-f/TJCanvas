// 通用输入框交互逻辑文件

$().ready(function () {
  /**过滤掉特殊字符*/
  $("input[name='j_username']").each(function () {
      $(this).blur(function () {
          this.value = $.trim(toSBC(this.value));
          for (var i = 0; i < this.value.length; i++) {
              if (this.value.indexOf("*") >= 0) {
                  this.value = this.value.replace("*", "");
              }
              if (this.value.indexOf("%") >= 0) {
                  this.value = this.value.replace("%", "");
              }
              if (this.value.indexOf("=") >= 0) {
                  this.value = this.value.replace("=", "");
              }
              if (this.value.indexOf("(") >= 0) {
                  this.value = this.value.replace("(", "");
              }
              if (this.value.indexOf(")") >= 0) {
                  this.value = this.value.replace(")", "");
              }
          }
      });
  });

  $('#j_username,#j_password,#j_checkcode,#j_new_password,#j_confirm_password').poshytip({
      className: 'tip-yellowsimple',
      showOn: 'none',
      alignTo: 'target',
      alignX: 'inner-left',
      offsetX: 50,
      offsetY: 5,
      fade: false,
      slide: true
  });
  $('#j_username,#j_password,#j_checkcode,#j_new_password,#j_confirm_password').each(function () {
      $(this).focus(function () {
          $('#j_username,#j_password,#j_checkcode,#j_new_password,#j_confirm_password').each(function () {
              $(this).poshytip('hide');
          });
      });
  });
});

// 页面输入框获得和失去焦点，显示文本提示和以及取消
$(function () {
  // $("#j_username").focus(function () {
  //     if ($("#j_username").val() == G_MAIN_USERNAME_TIP) {
  //         $("#j_username").val("");
  //         $("#j_username").css("color", "#333333")
  //     }
  // });

  // $("#j_password").focus(function () {
  //     $(this).siblings(".passwordLayer").hide();
  //     $(this).css("color", "#333333")
  // });

  $("#j_checkcode").focus(function () {
      if ($("#j_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#j_checkcode").val("");
          $("#j_checkcode").css("color", "#333333")
      }
  });

  $("#fs3_username").focus(function () {
      if ($("#fs3_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs3_username").val("");
          $("#fs3_username").css("color", "#333333")
      }
  });

  //2018-09-13: 一级otp登录
  $("#fs31_username").focus(function () {
      if ($("#fs31_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs31_username").val("");
          $("#fs31_username").css("color", "#333333")
      }
  });

  $("#fs3_password").focus(function () {
      $(this).siblings(".passwordLayer").hide();
      $(this).css("color", "#333333")
  });

  $("#fs3_checkcode").focus(function () {
      if ($("#fs3_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#fs3_checkcode").val("");
          $("#fs3_checkcode").css("color", "#333333")
      }
  });
  //2018-09-13: 一级otp登录
  $("#fs31_checkcode").focus(function () {
      if ($("#fs31_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#fs31_checkcode").val("");
          $("#fs31_checkcode").css("color", "#333333")
      }
  });

  //2018-09-18 : 二级otp登录 start
  $("#fs3_otpOrSms23").focus(function () {
      if ($("#fs3_otpOrSms23").val() == I18NMessage.loginOTPTip) {
          $("#fs3_otpOrSms23").val("");
          $("#fs3_otpOrSms23").css("color", "#333333")
      }
  });

  //2018-09-18 : 二级otp登录 end
  $("#fs31_otpOrSms").focus(function () {
      if ($("#fs31_otpOrSms").val() == I18NMessage.loginOTPTip) {
          $("#fs31_otpOrSms").val("");
          $("#fs31_otpOrSms").css("color", "#333333")
      }
  });

  $("#fs3_otpOrSms").focus(function () {
      if ($("#fs3_otpOrSms").val() == I18NMessage.loginOTPTip) {
          $("#fs3_otpOrSms").val("");
          $("#fs3_otpOrSms").css("color", "#333333")
      }
  });

  $("#fs4_username").focus(function () {
      if ($("#fs4_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs4_username").val("");
          $("#fs4_username").css("color", "#333333")
      }
  });
  // $("#fs41_username").focus(function () {
  //     if ($("#fs41_username").val() == G_MAIN_USERNAME_TIP) {
  //         $("#fs41_username").val("");
  //         $("#fs41_username").css("color", "#333333")
  //     }
  // });

  $("#fs44_username").focus(function () {
      if ($("#fs44_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs44_username").val("");
          $("#fs44_username").css("color", "#333333")
      }
  });

  $("#fs45_username").focus(function () {
      if ($("#fs45_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs45_username").val("");
          $("#fs45_username").css("color", "#333333")
      }
  });

  $("#fs46_username").focus(function () {
      if ($("#fs46_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs46_username").val("");
          $("#fs46_username").css("color", "#333333")
      }
  });

  $("#fs47_username").focus(function () {
      if ($("#fs47_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs47_username").val("");
          $("#fs47_username").css("color", "#333333")
      }
  });


  $("#fs4_password").focus(function () {
      $(this).siblings(".passwordLayer").hide();
      $(this).css("color", "#333333")
  });

  $("#sms_otpOrSms24").focus(function () {
      if ($("#sms_otpOrSms24").val() == I18NMessage.loginCheckMessageCodeTip) {
          $("#sms_otpOrSms24").val("");
          $("#sms_otpOrSms24").css("color", "#333333")
      }
  });

  // $("#sms1_otpOrSms").focus(function () {
  //     if ($("#sms1_otpOrSms").val() == I18NMessage.loginCheckMessageCodeTip) {
  //         $("#sms1_otpOrSms").val("");
  //         $("#sms1_otpOrSms").css("color", "#333333")
  //     }
  // });

  $("#fs41_checkcode").focus(function () {
      if ($("#fs41_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#fs41_checkcode").val("");
          $("#fs41_checkcode").css("color", "#333333")
      }
  });

  $("#fs4_checkcode").focus(function () {
      if ($("#fs4_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#fs4_checkcode").val("");
          $("#fs4_checkcode").css("color", "#333333")
      }
  });

  $("#fs5_username").focus(function () {
      if ($("#fs5_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fs5_username").val("");
          $("#fs5_username").css("color", "#333333")
      }
  });

  $("#fs5_password").focus(function () {
      $(this).siblings(".passwordLayer").hide();
      $(this).css("color", "#333333")
  });

  $("#fs5_checkcode").focus(function () {
      if ($("#fs5_checkcode").val() == I18NMessage.loginCheckCodeTip) {
          $("#fs5_checkcode").val("");
          $("#fs5_checkcode").css("color", "#333333")
      }
  });
  //证书绑定用户账号
  $("#b_username").focus(function () {
      if ($("#b_username").val() == G_MAIN_USERNAME_TIP) {
          $("#b_username").val("");
          $("#b_username").css("color", "#333333")
      }
  });
  $("#b_password").focus(function () {
      $(this).siblings(".passwordLayer").hide();
      $(this).css("color", "#333333")
  });
  //微信绑定用户账号
  // $("#w_username").focus(function () {
  //     if ($("#w_username").val() == G_MAIN_USERNAME_TIP) {
  //         $("#w_username").val("");
  //         $("#w_username").css("color", "#333333")
  //     }
  // });
  // $("#w_password").focus(function () {
  //     $(this).siblings(".passwordLayer").hide();
  //     $(this).css("color", "#333333")
  // });

  //fido绑定用户账号
  $("#fido_username").focus(function () {
      if ($("#fido_username").val() == G_MAIN_USERNAME_TIP) {
          $("#fido_username").val("");
          $("#fido_username").css("color", "#333333")
      }
  });
  $("#fido_password").focus(function () {
      $(this).siblings(".passwordLayer").hide();
      $(this).css("color", "#333333")
  });
});



$(function () {
  // $("#j_username").focusout(function () {
  //     if ($("#j_username").val() == "") {
  //         $("#j_username").val(G_MAIN_USERNAME_TIP);
  //         $("#j_username").css("color", "#cccccc")
  //     }
  // });

  // $("#j_password").focusout(function () {
  //     if ($(this).val() == "") {
  //         $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
  //     }
  // });

  $("#j_checkcode").focusout(function () {
      if ($("#j_checkcode").val() == "") {
          $("#j_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#j_checkcode").css("color", "#cccccc")
      }
  });

  $("#fs3_username").focusout(function () {
      if ($("#fs3_username").val() == "") {
          $("#fs3_username").val(G_MAIN_USERNAME_TIP);
          $("#fs3_username").css("color", "#cccccc")
      }
  });

  //208-09-13: 一级otp登录
  $("#fs31_username").focusout(function () {
      if ($("#fs31_username").val() == "") {
          $("#fs31_username").val(G_MAIN_USERNAME_TIP);
          $("#fs31_username").css("color", "#cccccc")
      }
  });

  $("#fs3_password").focusout(function () {
      if ($(this).val() == "") {
          $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
      }
  });

  $("#fs3_checkcode").focusout(function () {
      if ($("#fs3_checkcode").val() == "") {
          $("#fs3_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#fs3_checkcode").css("color", "#cccccc")
      }
  });

  //208-09-13: 一级otp登录
  $("#fs31_checkcode").focusout(function () {
      if ($("#fs31_checkcode").val() == "") {
          $("#fs31_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#fs31_checkcode").css("color", "#cccccc")
      }
  });

  $("#fs3_otpOrSms").focusout(function () {
      if ($("#fs3_otpOrSms").val() == "") {
          $("#fs3_otpOrSms").val(I18NMessage.loginOTPTip);
          $("#fs3_otpOrSms").css("color", "#cccccc")
      }
  });
  //208-09-13: end   一级otp登录
  $("#fs31_otpOrSms").focusout(function () {
      if ($("#fs31_otpOrSms").val() == "") {
          $("#fs31_otpOrSms").val(I18NMessage.loginOTPTip);
          $("#fs31_otpOrSms").css("color", "#cccccc")
      }
  });

  $("#fs4_username").focusout(function () {
      if ($("#fs4_username").val() == "") {
          $("#fs4_username").val(G_MAIN_USERNAME_TIP);
          $("#fs4_username").css("color", "#cccccc")
      }
  });
  // $("#fs41_username").focusout(function () {
  //     if ($("#fs41_username").val() == "") {
  //         $("#fs41_username").val(G_MAIN_USERNAME_TIP);
  //         $("#fs41_username").css("color", "#cccccc")
  //     }
  // });

  $("#fs44_username").focusout(function () {
      if ($("#fs44_username").val() == "") {
          $("#fs44_username").val(G_MAIN_USERNAME_TIP);
          $("#fs44_username").css("color", "#cccccc")
      }
  });

  $("#fs45_username").focusout(function () {
      if ($("#fs45_username").val() == "") {
          $("#fs45_username").val(G_MAIN_USERNAME_TIP);
          $("#fs45_username").css("color", "#cccccc")
      }
  });

  $("#fs46_username").focusout(function () {
      if ($("#fs46_username").val() == "") {
          $("#fs46_username").val(G_MAIN_USERNAME_TIP);
          $("#fs46_username").css("color", "#cccccc")
      }
  });

  $("#fs47_username").focusout(function () {
      if ($("#fs47_username").val() == "") {
          $("#fs47_username").val(G_MAIN_USERNAME_TIP);
          $("#fs47_username").css("color", "#cccccc")
      }
  });

  $("#fs4_password").focusout(function () {
      if ($(this).val() == "") {
          $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
      }
  });

  $("#sms_otpOrSms").focusout(function () {
      if ($("#sms_otpOrSms").val() == "") {
          $("#sms_otpOrSms").val(I18NMessage.loginCheckMessageCodeTip);
          $("#sms_otpOrSms").css("color", "#cccccc")
      }
  });
  // $("#sms1_otpOrSms").focusout(function () {
  //     if ($("#sms1_otpOrSms").val() == "") {
  //         $("#sms1_otpOrSms").val(I18NMessage.loginCheckMessageCodeTip);
  //         $("#sms1_otpOrSms").css("color", "#cccccc")
  //     }
  // });

  $("#fs41_checkcode").focusout(function () {
      if ($("#fs41_checkcode").val() == "") {
          $("#fs41_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#fs41_checkcode").css("color", "#cccccc")
      }
  });

  $("#fs4_checkcode").focusout(function () {
      if ($("#fs4_checkcode").val() == "") {
          $("#fs4_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#fs4_checkcode").css("color", "#cccccc")
      }
  });

  $("#fs5_username").focusout(function () {
      if ($("#fs5_username").val() == "") {
          $("#fs5_username").val(G_MAIN_USERNAME_TIP);
          $("#fs5_username").css("color", "#cccccc")
      }
  });

  $("#fs5_password").focusout(function () {
      if ($(this).val() == "") {
          $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
      }
  });

  $("#fs5_checkcode").focusout(function () {
      if ($("#fs5_checkcode").val() == "") {
          $("#fs5_checkcode").val(I18NMessage.loginCheckCodeTip);
          $("#fs5_checkcode").css("color", "#cccccc")
      }
  });

  // 修改用户账号
  $("#j_new_loginname").focus(function () {
      if ($("#j_new_loginname").val() == I18NMessage.loginNewUserAccountTip) {
          $("#j_new_loginname").val("");
          $("#j_new_loginname").css("color", "#333333")
      }
  });

  $("#j_new_loginname").focusout(function () {
      if ($("#j_new_loginname").val() == "") {
          $("#j_new_loginname").val(I18NMessage.loginNewUserAccountTip);
          $("#j_new_loginname").css("color", "#cccccc")
      }
  });
  // 证书绑定用户账号
  $("#b_username").focusout(function () {
      if ($("#b_username").val() == "") {
          $("#b_username").val(G_MAIN_USERNAME_TIP);
          $("#b_username").css("color", "#cccccc")
      }
  });
  $("#b_password").focusout(function () {
      if ($(this).val() == "") {
          $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
      }
  });
  // 微信绑定用户账号
  // $("#w_username").focusout(function () {
  //     if ($("#w_username").val() == "") {
  //         $("#w_username").val(G_MAIN_USERNAME_TIP);
  //         $("#w_username").css("color", "#cccccc")
  //     }
  // });

  // $("#w_password").focusout(function () {
  //     if ($(this).val() == "") {
  //         $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
  //     }
  // });

  // fido绑定用户账号
  $("#fido_username").focusout(function () {
      if ($("#fido_username").val() == "") {
          $("#fido_username").val(G_MAIN_USERNAME_TIP);
          $("#fido_username").css("color", "#cccccc")
      }
  });

  $("#fido_password").focusout(function () {
      if ($(this).val() == "") {
          $(this).siblings(".passwordLayer").html(I18NMessage.loginPasswordTip).show().css("color", "#cccccc");
      }
  });
});