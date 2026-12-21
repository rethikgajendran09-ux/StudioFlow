const studentService = require('../services/studentService');

async function list(req, res) {
  const students = await studentService.listStudents(req.validatedQuery);
  res.status(200).json({
    success: true,
    data: { students },
    meta: { count: students.length },
  });
}

async function getById(req, res) {
  const student = await studentService.getStudentById(req.validatedParams.id);
  res.status(200).json({
    success: true,
    data: { student },
  });
}

async function create(req, res) {
  const student = await studentService.createStudent(req.body);
  res.status(201).json({
    success: true,
    data: { student },
  });
}

async function update(req, res) {
  const student = await studentService.updateStudent(req.validatedParams.id, req.body);
  res.status(200).json({
    success: true,
    data: { student },
  });
}

async function updateStatus(req, res) {
  const student = await studentService.setStudentStatus(
    req.validatedParams.id,
    req.body.isActive
  );
  res.status(200).json({
    success: true,
    data: { student },
  });
}

module.exports = {
  list,
  getById,
  create,
  update,
  updateStatus,
};

